import logging
import mimetypes
import os
import posixpath
import uuid

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage, Storage
from django.utils.deconstruct import deconstructible
from supabase import create_client

logger = logging.getLogger(__name__)


class SupabaseStorageError(Exception):
    """Raised when a Supabase Storage operation fails or is misconfigured."""


@deconstructible
class SupabaseStorage(Storage):
    """Django Storage backend for private Supabase Storage buckets."""

    def __init__(
        self,
        supabase_url: str | None = None,
        service_role_key: str | None = None,
        bucket_name: str | None = None,
    ):
        self._supabase_url = supabase_url
        self._service_role_key = service_role_key
        self._bucket_name = bucket_name
        self._client = None

    @property
    def _local_fallback(self) -> FileSystemStorage:
        return FileSystemStorage(
            location=getattr(settings, "MEDIA_ROOT", None),
            base_url=getattr(settings, "MEDIA_URL", None),
        )

    @property
    def supabase_url(self) -> str:
        return (
            self._supabase_url
            if self._supabase_url is not None
            else getattr(settings, "SUPABASE_URL", "")
        ).strip()

    @property
    def service_role_key(self) -> str:
        return (
            self._service_role_key
            if self._service_role_key is not None
            else getattr(settings, "SUPABASE_SERVICE_ROLE_KEY", "")
        ).strip()

    @property
    def bucket_name(self) -> str:
        return (
            self._bucket_name
            if self._bucket_name is not None
            else getattr(settings, "SUPABASE_BUCKET_NAME", "reagentflow-documents")
        ).strip() or "reagentflow-documents"

    def _validate_config(self) -> None:
        missing = []
        if not self.supabase_url:
            missing.append("SUPABASE_URL")
        if not self.service_role_key:
            missing.append("SUPABASE_SERVICE_ROLE_KEY")
        if not self.bucket_name:
            missing.append("SUPABASE_BUCKET_NAME")
        if missing:
            raise ImproperlyConfigured(
                f"Supabase Storage configuration is incomplete. Missing: {', '.join(missing)}."
            )

    def _get_bucket(self):
        self._validate_config()
        if self._client is None:
            self._client = create_client(self.supabase_url, self.service_role_key)
        return self._client.storage.from_(self.bucket_name)

    @staticmethod
    def _normalize_name(name: str) -> str:
        cleaned = (name or "").replace("\\", "/").lstrip("/")
        return posixpath.normpath(cleaned) if cleaned else ""

    def get_available_name(self, name: str, max_length: int | None = None) -> str:
        normalized = self._normalize_name(name)
        directory, filename = posixpath.split(normalized)
        unique_name = f"{uuid.uuid4().hex}_{filename}"
        candidate = posixpath.join(directory, unique_name) if directory else unique_name
        if max_length and len(candidate) > max_length:
            stem, ext = os.path.splitext(filename)
            prefix = f"{directory}/" if directory else ""
            uid_part = f"{uuid.uuid4().hex}_"
            avail = max(1, max_length - len(prefix) - len(uid_part) - len(ext))
            candidate = f"{prefix}{uid_part}{stem[:avail]}{ext}"
        return candidate

    def _save(self, name: str, content) -> str:
        object_path = self._normalize_name(name)
        max_bytes = getattr(settings, "MAX_DOCUMENT_UPLOAD_SIZE", 10 * 1024 * 1024)
        file_size = getattr(content, "size", None)
        if file_size is not None and file_size > max_bytes:
            raise SupabaseStorageError(
                f"File size ({file_size} bytes) exceeds maximum allowed ({max_bytes} bytes)."
            )

        if hasattr(content, "seek"):
            content.seek(0)
        data = content.read()
        if len(data) > max_bytes:
            raise SupabaseStorageError(
                f"File size ({len(data)} bytes) exceeds maximum allowed ({max_bytes} bytes)."
            )

        mime_type = getattr(content, "content_type", None)
        if not mime_type:
            mime_type, _ = mimetypes.guess_type(object_path)
        mime_type = mime_type or "application/octet-stream"

        try:
            bucket = self._get_bucket()
            bucket.upload(
                object_path,
                data,
                file_options={"content-type": mime_type, "upsert": "false"},
            )
        except ImproperlyConfigured:
            raise
        except Exception as exc:
            logger.exception("Supabase upload failed for object_path=%s", object_path)
            raise SupabaseStorageError("Failed to upload file to Supabase Storage.") from exc

        return object_path

    def _open(self, name: str, mode: str = "rb"):
        object_path = self._normalize_name(name)
        try:
            bucket = self._get_bucket()
            if bucket.exists(object_path):
                data = bucket.download(object_path)
                return ContentFile(data, name=posixpath.basename(object_path))
        except ImproperlyConfigured:
            if self._local_fallback.exists(object_path):
                return self._local_fallback.open(object_path, mode=mode)
            raise
        except Exception as exc:
            if self._local_fallback.exists(object_path):
                return self._local_fallback.open(object_path, mode=mode)
            logger.exception("Supabase download failed for object_path=%s", object_path)
            raise SupabaseStorageError("Failed to download file from Supabase Storage.") from exc

        if self._local_fallback.exists(object_path):
            return self._local_fallback.open(object_path, mode=mode)

        raise FileNotFoundError(f"Document '{object_path}' was not found in storage.")

    def exists(self, name: str) -> bool:
        object_path = self._normalize_name(name)
        if not object_path:
            return False
        try:
            bucket = self._get_bucket()
            if bucket.exists(object_path):
                return True
        except ImproperlyConfigured:
            return self._local_fallback.exists(object_path)
        except Exception as exc:
            if self._local_fallback.exists(object_path):
                return True
            logger.exception("Supabase exists check failed for object_path=%s", object_path)
            raise SupabaseStorageError("Failed to check file existence in Supabase Storage.") from exc

        return self._local_fallback.exists(object_path)

    def delete(self, name: str) -> None:
        object_path = self._normalize_name(name)
        if not object_path:
            return

        if self._local_fallback.exists(object_path):
            try:
                self._local_fallback.delete(object_path)
            except OSError as exc:
                logger.warning("Local fallback delete failed for %s: %s", object_path, exc)

        try:
            bucket = self._get_bucket()
            if bucket.exists(object_path):
                bucket.remove([object_path])
        except ImproperlyConfigured:
            raise
        except Exception as exc:
            logger.exception("Supabase delete failed for object_path=%s", object_path)
            raise SupabaseStorageError("Failed to delete file from Supabase Storage.") from exc

    def size(self, name: str) -> int:
        object_path = self._normalize_name(name)
        try:
            bucket = self._get_bucket()
            if bucket.exists(object_path):
                info = bucket.info(object_path) or {}
                meta = info.get("metadata") or {}
                raw_size = info.get("size") or meta.get("size")
                if raw_size is not None:
                    return int(raw_size)
        except ImproperlyConfigured:
            if self._local_fallback.exists(object_path):
                return self._local_fallback.size(object_path)
            raise
        except Exception as exc:
            if self._local_fallback.exists(object_path):
                return self._local_fallback.size(object_path)
            logger.exception("Supabase size check failed for object_path=%s", object_path)
            raise SupabaseStorageError("Failed to get file size from Supabase Storage.") from exc

        if self._local_fallback.exists(object_path):
            return self._local_fallback.size(object_path)
        raise FileNotFoundError(f"Document '{object_path}' was not found in storage.")

    def url(self, name: str) -> str:
        raise NotImplementedError(
            "Private Supabase documents must be accessed through the authenticated download endpoint."
        )
