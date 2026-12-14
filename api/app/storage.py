"""
FişAnalytics — Layer 2 MinIO S3 Object Storage Client (FR-4.1, P1-3, P1-4)
Uses a dedicated boto3 Session, 40-connection pool, guaranteed StreamingBody cleanup,
and chunked streaming downloads so large originals never spike API container RAM.
"""

from __future__ import annotations

import logging
from typing import Iterator, Tuple

import boto3
from botocore.config import Config as BotoConfig
from botocore.exceptions import ClientError

from app.config import get_settings

logger = logging.getLogger("api.storage")


class MinioStorage:
    def __init__(self) -> None:
        settings = get_settings()
        self.bucket = settings.minio_bucket
        session = boto3.session.Session()
        self.client = session.client(
            "s3",
            endpoint_url=settings.minio_endpoint,
            aws_access_key_id=settings.minio_root_user,
            aws_secret_access_key=settings.minio_root_password,
            region_name="us-east-1",
            config=BotoConfig(
                signature_version="s3v4",
                s3={"addressing_style": "path"},
                connect_timeout=5,
                read_timeout=30,
                max_pool_connections=40,
                retries={"max_attempts": 2, "mode": "standard"},
            ),
        )

    def ensure_bucket(self) -> None:
        try:
            self.client.head_bucket(Bucket=self.bucket)
        except ClientError:
            logger.info("Creating MinIO bucket: %s", self.bucket)
            self.client.create_bucket(Bucket=self.bucket)

    def ping(self) -> bool:
        try:
            self.client.head_bucket(Bucket=self.bucket)
            return True
        except Exception:
            return False

    def put_bytes(self, object_key: str, data: bytes, content_type: str) -> str:
        self.client.put_object(
            Bucket=self.bucket,
            Key=object_key,
            Body=data,
            ContentType=content_type,
        )
        return f"s3://{self.bucket}/{object_key}"

    def get_bytes(self, object_key: str) -> Tuple[bytes, str]:
        resp = self.client.get_object(Bucket=self.bucket, Key=object_key)
        body_stream = resp["Body"]
        try:
            body = body_stream.read()
        finally:
            body_stream.close()
        ctype = resp.get("ContentType") or "application/octet-stream"
        return body, ctype

    def open_stream(self, object_key: str) -> Tuple[Iterator[bytes], str]:
        resp = self.client.get_object(Bucket=self.bucket, Key=object_key)
        body_stream = resp["Body"]
        ctype = resp.get("ContentType") or "application/octet-stream"

        def _iter_chunks() -> Iterator[bytes]:
            try:
                for chunk in body_stream.iter_chunks(chunk_size=65536):
                    if chunk:
                        yield chunk
            finally:
                body_stream.close()

        return _iter_chunks(), ctype

    def delete_object(self, object_key: str) -> None:
        try:
            self.client.delete_object(Bucket=self.bucket, Key=object_key)
        except ClientError as exc:
            logger.warning("Failed deleting MinIO key %s: %s", object_key, exc)

    def key_from_uri(self, uri: str) -> str:
        prefix = f"s3://{self.bucket}/"
        if uri.startswith(prefix):
            return uri[len(prefix):]
        return uri.lstrip("/")


_storage: MinioStorage | None = None


def init_storage() -> MinioStorage:
    global _storage
    if _storage is None:
        _storage = MinioStorage()
    _storage.ensure_bucket()
    return _storage


def get_storage() -> MinioStorage:
    if _storage is None:
        raise RuntimeError("MinIO storage has not been initialized.")
    return _storage
