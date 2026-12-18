"""Medical document storage, text extraction, OCR and lab-value parsing."""
from __future__ import annotations

import hashlib
import io
import logging
import re
import shutil
import uuid
from pathlib import Path

import fitz  # PyMuPDF
from PIL import Image
from sqlalchemy.orm import Session

from app.ai.base import AIProviderError
from app.ai.prompts import DOCUMENT_EXPLAIN_PROMPT
from app.ai.provider import get_provider
from app.core.config import settings
from app.core.errors import NotFoundError, ServiceUnavailableError, ValidationAppError
from app.db.base import utcnow
from app.models.document import DocumentLabValue, UploadedDocument
from app.models.enums import DocumentStatus, LabFlag
from app.models.user import User
from app.services.audit import record_audit
from app.services.notifications import notify

logger = logging.getLogger("mediguard.documents")

ALLOWED_TYPES = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
}
MAGIC_SIGNATURES = {
    ".pdf": (b"%PDF",),
    ".jpg": (b"\xff\xd8\xff",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
}

OCR_MIN_CHARS_PER_PAGE = 40
MAX_LAB_VALUES = 60

# Report header labels that look like "Label: value" lines but are not measurements.
# Without this guard, "Date: 2026-12-09" is read as a test named "Date".
NON_MEASUREMENT_LABELS = {
    "date",
    "dob",
    "date of birth",
    "age",
    "sex",
    "gender",
    "patient",
    "patient name",
    "name",
    "referred by",
    "ref by",
    "sample",
    "sample type",
    "collected",
    "collected on",
    "received",
    "reported",
    "printed",
    "lab no",
    "bill no",
    "id",
    "uhid",
    "mrn",
    "phone",
    "address",
    "barcode",
    "accession",
    "hospital",
    "doctor",
    "consultant",
}


def storage_root() -> Path:
    root = Path(settings.UPLOAD_DIR)
    if not root.is_absolute():
        root = Path.cwd() / root
    root.mkdir(parents=True, exist_ok=True)
    return root


def ocr_available() -> bool:
    return shutil.which("tesseract") is not None


def validate_upload(filename: str, content_type: str | None, data: bytes) -> str:
    if not data:
        raise ValidationAppError("The uploaded file is empty.")
    if len(data) > settings.MAX_UPLOAD_MB * 1024 * 1024:
        raise ValidationAppError(f"Files must be {settings.MAX_UPLOAD_MB} MB or smaller.")
    extension = ALLOWED_TYPES.get((content_type or "").split(";")[0].strip().lower())
    if extension is None:
        suffix = Path(filename or "").suffix.lower()
        extension = {".pdf": ".pdf", ".jpg": ".jpg", ".jpeg": ".jpg", ".png": ".png"}.get(suffix)
    if extension is None:
        raise ValidationAppError("Only PDF, JPG or PNG files are supported.")
    if not any(data.startswith(sig) for sig in MAGIC_SIGNATURES[extension]):
        raise ValidationAppError("The file content does not match its type. Please upload a real PDF or image.")
    return extension


def _ocr_image(image: Image.Image) -> str:
    import pytesseract

    return pytesseract.image_to_string(image)  # type: ignore[no-any-return]


def extract_pdf(data: bytes) -> tuple[str, int, bool]:
    text_parts: list[str] = []
    ocr_used = False
    with fitz.open(stream=data, filetype="pdf") as document:
        page_count = document.page_count
        for page in document:
            page_text = page.get_text().strip()
            if len(page_text) < OCR_MIN_CHARS_PER_PAGE and settings.OCR_ENABLED and ocr_available():
                try:
                    pixmap = page.get_pixmap(dpi=200)
                    image = Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)
                    page_text = (_ocr_image(image) or "").strip()
                    ocr_used = True
                except Exception:  # pragma: no cover - OCR binary/runtime issues
                    logger.warning("OCR failed for a PDF page", exc_info=True)
            if page_text:
                text_parts.append(page_text)
    return "\n\n".join(text_parts), page_count, ocr_used


def extract_image(data: bytes) -> tuple[str, int, bool]:
    with Image.open(io.BytesIO(data)) as image:
        image = image.convert("RGB")
        if settings.OCR_ENABLED and ocr_available():
            return _ocr_image(image).strip(), 1, True
    raise ValidationAppError(
        "OCR is not available on this server, so images cannot be read. Please upload the original PDF instead."
    )


def ocr_status_message() -> str | None:
    if settings.OCR_ENABLED and not ocr_available():
        return "OCR engine not installed: scanned pages and images cannot be read on this server."
    return None


def parse_lab_values(text: str) -> list[dict]:
    """Extract conservative lab-value candidates from report text.

    A candidate is only produced when the line also contains a unit, a reference
    range, or an explicit separators (`:`/`=`). Reference ranges are never
    invented: when no range is printed on the document, none is stored.
    """
    results: list[dict] = []
    seen: set[str] = set()
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if len(line) < 4 or len(line) > 160:
            continue
        match = re.search(r"(?<![A-Za-z])-?\d+(?:\.\d+)?", line)
        if not match:
            continue
        name = line[: match.start()].strip(" :=\t-–")
        if not (2 <= len(name) <= 50) or not re.search(r"[A-Za-z]", name):
            continue
        if name.lower().strip(" .:#") in NON_MEASUREMENT_LABELS:
            continue
        if re.fullmatch(r"[\d/. -]+", name):
            continue
        rest = line[match.end() :]
        unit_match = re.match(r"\s*([a-zA-Zµμ%][a-zA-Z0-9%µμ/^.\-]{0,12})", rest)
        unit = unit_match.group(1) if unit_match else None
        range_match = re.search(
            r"(\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?)", rest, re.IGNORECASE
        )
        has_separator = any(sep in line[: match.start()] for sep in (":", "="))
        if not (unit or range_match or has_separator):
            continue
        key = name.lower()
        if key in seen:
            continue
        seen.add(key)
        try:
            value = float(match.group(0))
        except ValueError:
            continue
        flag = LabFlag.unknown
        reference_range = None
        if range_match:
            low, high = float(range_match.group(1)), float(range_match.group(2))
            if low > high:
                # Reversed "range" is a date (2026-12-09) or a typo, never a printed
                # reference interval. Skip the line rather than invent a flag.
                continue
            reference_range = f"{range_match.group(1)} - {range_match.group(2)}"
            flag = LabFlag.low if value < low else (LabFlag.high if value > high else LabFlag.normal)
        results.append(
            {
                "test_name": name[:120],
                "raw_value": match.group(0),
                "numeric_value": value,
                "unit": unit[:40] if unit else None,
                "reference_range": reference_range,
                "flag": flag,
            }
        )
        if len(results) >= MAX_LAB_VALUES:
            break
    return results


def process_document(db: Session, document: UploadedDocument, data: bytes) -> UploadedDocument:
    document.status = DocumentStatus.processing
    db.commit()
    try:
        if document.mime_type == "application/pdf":
            text, pages, ocr_used = extract_pdf(data)
        else:
            text, pages, ocr_used = extract_image(data)
        document.extracted_text = text or None
        document.page_count = pages
        document.ocr_used = ocr_used
        if not (text or "").strip():
            document.status = DocumentStatus.failed
            document.processing_error = (
                "No readable text was found. The scan may be low quality, or OCR may be unavailable."
            )
        else:
            document.status = DocumentStatus.ready
            document.processing_error = None
            for value in parse_lab_values(text):
                document.lab_values.append(
                    DocumentLabValue(
                        test_name=value["test_name"],
                        raw_value=value["raw_value"],
                        numeric_value=value["numeric_value"],
                        unit=value["unit"],
                        reference_range=value["reference_range"],
                        flag=value["flag"],
                        confirmed=False,
                    )
                )
        document.updated_at = utcnow()
        if document.status == DocumentStatus.ready:
            notify(
                db,
                document.user_id,
                kind="document",
                title="Document processed",
                body=f"“{document.title}” was processed. Review the extracted text before saving any values to your health record.",
                link=f"/documents/{document.id}",
            )
        else:
            notify(
                db,
                document.user_id,
                kind="document",
                title="Document could not be read",
                body=document.processing_error or "The document could not be processed.",
                link=f"/documents/{document.id}",
            )
        db.commit()
    except ValidationAppError as exc:
        document.status = DocumentStatus.failed
        document.processing_error = exc.message
        db.commit()
    except Exception as exc:  # pragma: no cover - corrupt files/fonts etc.
        logger.exception("Document processing failed")
        document.status = DocumentStatus.failed
        document.processing_error = f"Processing failed ({type(exc).__name__}). Try a clearer copy of the document."
        db.commit()
    db.refresh(document)
    return document


def save_upload(
    db: Session,
    user: User,
    *,
    filename: str,
    content_type: str | None,
    data: bytes,
    title: str | None,
    ai_consent: bool,
    meta: dict | None = None,
) -> UploadedDocument:
    extension = validate_upload(filename, content_type, data)
    mime_type = next((mime for mime, ext in ALLOWED_TYPES.items() if ext == extension), "application/octet-stream")
    user_dir = storage_root() / user.id
    user_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{extension}"
    path = user_dir / stored_name
    path.write_bytes(data)

    document = UploadedDocument(
        user_id=user.id,
        title=(title or Path(filename).stem or "Medical document")[:160],
        original_filename=Path(filename or "document").name[:255],
        stored_path=f"{user.id}/{stored_name}",
        mime_type=mime_type,
        size_bytes=len(data),
        sha256=hashlib.sha256(data).hexdigest(),
        status=DocumentStatus.pending,
        ai_processing_consented=ai_consent,
    )
    db.add(document)
    db.flush()
    record_audit(
        db,
        action="document.uploaded",
        actor_id=user.id,
        target_type="document",
        target_id=document.id,
        meta={"mime_type": mime_type, "size_bytes": len(data), "ai_consent": ai_consent},
        ip_address=(meta or {}).get("ip"),
    )
    db.commit()

    try:
        return process_document(db, document, data)
    except Exception:
        path.unlink(missing_ok=True)
        raise


def document_path(document: UploadedDocument) -> Path:
    root = storage_root().resolve()
    candidate = (root / document.stored_path).resolve()
    if root not in candidate.parents and candidate != root:
        raise NotFoundError("Document file not found.")
    if not candidate.exists():
        raise NotFoundError("The stored file for this document is missing.")
    return candidate


def delete_document(db: Session, user: User, document_id: str) -> None:
    document = db.get(UploadedDocument, document_id)
    if document is None or document.user_id != user.id:
        raise NotFoundError("Document not found.")
    try:
        path = storage_root() / document.stored_path
        if path.exists() and str(path.resolve()).startswith(str(storage_root().resolve())):
            path.unlink()
    except OSError:  # pragma: no cover - filesystem issues
        logger.warning("Could not remove stored file for document %s", document.id)
    db.delete(document)
    record_audit(db, action="document.deleted", actor_id=user.id, target_type="document", target_id=document_id)
    db.commit()


async def explain_term(term: str, language: str) -> tuple[str, str, str | None]:
    """Explain a medical term. Returns (explanation, mode, notice)."""
    try:
        provider = get_provider()
        result = await provider.generate(
            system_prompt=DOCUMENT_EXPLAIN_PROMPT.format(language=language),
            history=[],
            user_message=f"Explain the medical term or measurement: {term}",
            language=language,
        )
        return result.text, result.mode, None if result.mode == "live" else "Offline development mode: extractive output, no language model connected."
    except AIProviderError as exc:
        glossary = _glossary_lookup(term)
        if glossary:
            return glossary, "unavailable", f"AI provider unavailable ({exc}). Showing the curated glossary definition."
        raise ServiceUnavailableError(
            "The explanation service is unavailable and this term is not in the curated glossary."
        ) from exc


_GLOSSARY_CACHE: dict[str, dict[str, str]] | None = None


def _glossary_lookup(term: str) -> str | None:
    global _GLOSSARY_CACHE
    if _GLOSSARY_CACHE is None:
        import json

        path = Path(__file__).resolve().parent.parent / "data" / "glossary.json"
        try:
            _GLOSSARY_CACHE = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            _GLOSSARY_CACHE = {}
    key = term.strip().lower()
    entry = _GLOSSARY_CACHE.get(key)
    if not entry:
        for name, value in _GLOSSARY_CACHE.items():
            if name in key or key in name:
                entry = value
                break
    return entry.get("definition") if entry else None
