"""Secure Document Upload & Authorized Verification Route.

- Accepts PDF, JPG, PNG only (max 5 MB) with extension + magic-byte validation.
- Stores files outside public webroot under backend/uploads/.
- Strict RBAC: Citizens can only access their own family's documents.
- Officers can review & mark documents: verified | pending | mismatch.
- NEVER marks a government medical certificate genuine solely by file appearance.
"""
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth.dependencies import can_officer_access_district, get_current_user, require_citizen, require_officer
from app.database.session import get_db
from app.models import AuthorizedHospital, DocumentUpload, Family, User
from app.services.audit import log_audit, notify_user

router = APIRouter(prefix="/api/documents", tags=["Documents & Verification"])

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_TYPES = {
    ".pdf": "application/pdf",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
}


def _check_magic_bytes(header: bytes, ext: str) -> bool:
    if ext == ".pdf":
        return header.startswith(b"%PDF")
    if ext in (".jpg", ".jpeg"):
        return header.startswith(b"\xff\xd8\xff")
    if ext == ".png":
        return header.startswith(b"\x89PNG\r\n\x1a\n")
    return False


class DocumentVerifyRequest(BaseModel):
    verification_status: str = Field(..., pattern="^(pending|verified|mismatch)$")
    mismatch_reason: Optional[str] = Field(None, max_length=1000)


def _serialize_doc(doc: DocumentUpload, db: Session) -> dict:
    hospital_match = None
    if doc.doc_type == "medical_certificate" and doc.hospital_name:
        needle = doc.hospital_name.strip().lower()
        matches = db.query(AuthorizedHospital).all()
        matched = next((h for h in matches if h.name.lower() in needle or needle in h.name.lower() or h.mandal.lower() in needle), None)
        hospital_match = {
            "in_directory": matched is not None,
            "matched_hospital": matched.name if matched else None,
            "note": (
                "Hospital name appears in the West Godavari government hospital directory — manual officer verification of stamp, certificate number, and authority is STILL REQUIRED."
                if matched
                else "Hospital name not found in the West Godavari secondary government hospital directory — officer must verify issuing authority manually."
            ),
        }
    return {
        "id": doc.id,
        "family_id": doc.family_id,
        "doc_type": doc.doc_type,
        "doc_number": doc.doc_number,
        "original_filename": doc.original_filename,
        "mime_type": doc.mime_type,
        "file_size_bytes": doc.file_size_bytes,
        "hospital_name": doc.hospital_name,
        "issuing_authority": doc.issuing_authority,
        "hospital_directory_check": hospital_match,
        "verification_status": doc.verification_status,
        "mismatch_reason": doc.mismatch_reason,
        "uploaded_at": doc.uploaded_at.isoformat() if doc.uploaded_at else None,
        "verified_at": doc.verified_at.isoformat() if doc.verified_at else None,
    }


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_document(
    family_id: int = Form(...),
    doc_type: str = Form(...),
    doc_number: Optional[str] = Form(None),
    hospital_name: Optional[str] = Form(None),
    issuing_authority: Optional[str] = Form(None),
    file: UploadFile = File(...),
    user: User = Depends(require_citizen),
    db: Session = Depends(get_db),
):
    fam = db.query(Family).filter(Family.id == family_id).first()
    if not fam or fam.citizen_id != user.citizen_profile.id:
        raise HTTPException(status_code=404, detail="Authorized family record not found.")

    valid_doc_types = {
        "ration_card", "income_certificate", "udid_card",
        "medical_certificate", "medical_report", "prescription", "other",
    }
    if doc_type not in valid_doc_types:
        raise HTTPException(status_code=400, detail=f"Unsupported document type: {doc_type}")

    orig_name = Path(file.filename or "document").name
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Only PDF, JPG, and PNG files are allowed.")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds maximum size limit of 5 MB.")
    if not _check_magic_bytes(content[:16], ext):
        raise HTTPException(status_code=400, detail="File contents do not match the declared PDF/JPG/PNG format.")

    stored_name = f"{fam.family_code}_{doc_type}_{uuid.uuid4().hex[:12]}{ext}"
    dest = UPLOAD_DIR / stored_name
    dest.write_bytes(content)

    doc = DocumentUpload(
        family_id=fam.id,
        doc_type=doc_type,
        doc_number=doc_number.strip() if doc_number else None,
        original_filename=orig_name,
        stored_filename=stored_name,
        mime_type=ALLOWED_TYPES[ext],
        file_size_bytes=len(content),
        hospital_name=hospital_name.strip() if hospital_name else None,
        issuing_authority=issuing_authority.strip() if issuing_authority else None,
        verification_status="pending",
    )
    db.add(doc)
    log_audit(
        db,
        action="DOCUMENT_UPLOADED",
        entity_type="document",
        entity_id=stored_name,
        details={"family": fam.family_code, "doc_type": doc_type, "size": len(content)},
        actor=user,
    )
    db.commit()
    db.refresh(doc)
    return _serialize_doc(doc, db)


@router.get("/family/{family_id}")
def list_family_documents(family_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    fam = db.query(Family).filter(Family.id == family_id).first()
    if not fam:
        raise HTTPException(status_code=404, detail="Family not found.")
    if user.role == "citizen":
        if fam.citizen_id != user.citizen_profile.id:
            raise HTTPException(status_code=403, detail="Access denied.")
    else:
        if not can_officer_access_district(user, fam.district):
            raise HTTPException(status_code=403, detail="Access denied outside assigned district.")
    docs = db.query(DocumentUpload).filter(DocumentUpload.family_id == fam.id).order_by(DocumentUpload.uploaded_at.desc()).all()
    return [_serialize_doc(d, db) for d in docs]


@router.get("/{doc_id}/download")
def download_document(doc_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc = db.query(DocumentUpload).filter(DocumentUpload.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    fam = doc.family
    if user.role == "citizen":
        if fam.citizen_id != user.citizen_profile.id:
            raise HTTPException(status_code=403, detail="Access denied to another citizen's private document.")
    else:
        if not can_officer_access_district(user, fam.district):
            raise HTTPException(status_code=403, detail="Unauthorized district scope.")
    path = UPLOAD_DIR / doc.stored_filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Stored file not found on disk.")
    return FileResponse(path, media_type=doc.mime_type, filename=doc.original_filename)


@router.put("/{doc_id}/verify")
def verify_document(
    doc_id: int,
    payload: DocumentVerifyRequest,
    user: User = Depends(require_officer),
    db: Session = Depends(get_db),
):
    doc = db.query(DocumentUpload).filter(DocumentUpload.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    if not can_officer_access_district(user, doc.family.district):
        raise HTTPException(status_code=403, detail="Unauthorized district scope.")
    if payload.verification_status == "mismatch" and not (payload.mismatch_reason and payload.mismatch_reason.strip()):
        raise HTTPException(status_code=400, detail="Please provide a mismatch reason so the citizen can correct and resubmit.")

    doc.verification_status = payload.verification_status
    doc.mismatch_reason = payload.mismatch_reason.strip() if payload.mismatch_reason else None
    doc.verified_by = user.employee_profile.id
    doc.verified_at = datetime.now(timezone.utc)

    notify_user(
        db,
        doc.family.citizen.user_id,
        f"Document {payload.verification_status.title()} — {doc.doc_type.replace('_', ' ').title()}",
        (
            f"Your uploaded {doc.doc_type.replace('_', ' ')} ({doc.original_filename}) was marked "
            f"{payload.verification_status.upper()} by an authorized welfare officer."
            + (f" Reason: {doc.mismatch_reason}" if doc.mismatch_reason else "")
        ),
        category="status",
        link="/citizen/applications",
    )
    log_audit(
        db,
        action="DOCUMENT_VERIFIED",
        entity_type="document",
        entity_id=str(doc.id),
        details={"doc_type": doc.doc_type, "status": payload.verification_status, "reason": doc.mismatch_reason},
        actor=user,
    )
    db.commit()
    db.refresh(doc)
    return _serialize_doc(doc, db)


@router.delete("/{doc_id}")
def delete_document(
    doc_id: int,
    user: User = Depends(require_citizen),
    db: Session = Depends(get_db),
):
    """Allow a citizen to remove or replace an unverified uploaded document."""
    doc = db.query(DocumentUpload).filter(DocumentUpload.id == doc_id).first()
    if not doc or doc.family.citizen_id != user.citizen_profile.id:
        raise HTTPException(status_code=404, detail="Document not found.")
    if doc.verification_status == "verified":
        raise HTTPException(status_code=400, detail="Verified documents cannot be removed directly. Please contact a welfare officer.")

    path = UPLOAD_DIR / doc.stored_filename
    if path.exists():
        try:
            path.unlink()
        except OSError:
            pass

    deleted_name = doc.original_filename
    deleted_type = doc.doc_type
    db.delete(doc)
    log_audit(
        db,
        action="DOCUMENT_REMOVED",
        entity_type="document",
        entity_id=str(doc_id),
        details={"doc_type": deleted_type, "filename": deleted_name},
        actor=user,
    )
    db.commit()
    return {"message": f"Removed document '{deleted_name}'.", "deleted_id": doc_id}
