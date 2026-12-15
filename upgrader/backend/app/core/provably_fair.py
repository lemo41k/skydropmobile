import hashlib
import hmac
import secrets


def generate_server_seed() -> str:
    return secrets.token_hex(32)


def hash_server_seed(server_seed: str) -> str:
    return hashlib.sha256(server_seed.encode("utf-8")).hexdigest()


def compute_roll(server_seed: str, client_seed: str, nonce: int) -> float:
    """Deterministic Provably Fair roll in [0.0, 1.0) using HMAC-SHA256."""
    message = f"{client_seed}:{nonce}".encode("utf-8")
    digest = hmac.new(server_seed.encode("utf-8"), message, hashlib.sha256).hexdigest()
    roll_int = int(digest[:8], 16)
    return roll_int / 0x100000000
