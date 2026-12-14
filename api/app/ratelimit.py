"""
FişAnalytics — Layer 2 Sliding-Window Rate Limiter (C-2 Defense)
Lightweight, thread-safe in-memory sliding-window limiter protecting authentication
and AI-inference upload endpoints against brute force and resource exhaustion.
"""

from __future__ import annotations

import threading
import time
from collections import deque
from typing import Deque, Dict, Tuple

from fastapi import HTTPException, Request, status

_lock = threading.Lock()
_buckets: Dict[Tuple[str, str], Deque[float]] = {}
_last_prune = 0.0
_MAX_BUCKETS = 10_000


def client_ip(request: Request) -> str:
    # Use direct socket peer IP (avoid trusting spoofable X-Forwarded-For unless behind trusted proxy)
    return request.client.host if request.client else "unknown"


def enforce_rate_limit(
    *,
    bucket: str,
    key: str,
    limit: int,
    window_seconds: int,
) -> None:
    global _last_prune
    now = time.monotonic()
    cutoff = now - float(window_seconds)

    with _lock:
        # Opportunistically prune idle keys every 5 minutes to keep memory bounded
        if now - _last_prune > 300.0 or len(_buckets) > _MAX_BUCKETS:
            stale_keys = [k for k, dq in _buckets.items() if not dq or dq[-1] < now - 900.0]
            for k in stale_keys:
                del _buckets[k]
            if len(_buckets) > _MAX_BUCKETS:
                # Evict oldest buckets cleanly if under distributed IP spray
                oldest = sorted(_buckets.items(), key=lambda item: item[1][-1] if item[1] else 0.0)
                for k, _ in oldest[: len(_buckets) - (_MAX_BUCKETS // 2)]:
                    del _buckets[k]
            _last_prune = now

        dq = _buckets.get((bucket, key))
        if dq is None:
            dq = deque()
            _buckets[(bucket, key)] = dq

        while dq and dq[0] <= cutoff:
            dq.popleft()

        if len(dq) >= limit:
            retry_after = max(1, int(window_seconds - (now - dq[0])))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please wait before trying again.",
                headers={"Retry-After": str(retry_after)},
            )

        dq.append(now)
