"""Compare the user-provided a11 build to the checked-in runtime assets, read-only."""
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / "tools"))
from extract_hancock_java import ARCHIVE, JAR, TARGET, extract

JAR_SHA256 = "1106ef927ca43369098d5632bb9e1247952bd30d8abef3296045147547a6f5cc"


def verify(archive, target):
    with zipfile.ZipFile(archive) as outer:
        source = outer.read(JAR)
    digest = hashlib.sha256(source).hexdigest()
    if digest != JAR_SHA256:
        raise ValueError(f"Unexpected a11 JAR SHA-256: {digest}")
    print(f"a11 SHA-256 {digest}")
    expected = {}
    with zipfile.ZipFile(io.BytesIO(source)) as jar:
        for pack, index in (("RP10", 9), ("RP16", 5)):
            png, expected[pack] = extract(jar, pack, index)
            path = target / f"hancock-java-{pack}.png"
            if path.read_bytes() != png:
                raise ValueError(f"PNG differs from {pack}: {path}")
            print(f"{pack}: {len(expected[pack])} regions, SHA-256 {hashlib.sha256(png).hexdigest()}")
    table = target / "hancock-java.json"
    if json.loads(table.read_text(encoding="utf-8")) != expected:
        raise ValueError(f"Region table differs from a11: {table}")
    print("OK: both PNG blocks and both region tables match a11")


if __name__ == "__main__":
    try:
        verify(ARCHIVE, TARGET)
    except (OSError, ValueError, KeyError, zipfile.BadZipFile) as error:
        sys.exit(f"Source verification failed: {error}")
