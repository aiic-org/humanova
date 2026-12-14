"""Smoke checks for the scaffold's declared runtime dependencies."""

from importlib import import_module

import pytest


@pytest.mark.parametrize(
    "module_name",
    ["haystack", "fastapi", "uvicorn", "pydantic", "python_multipart", "PIL.Image"],
)
def test_runtime_dependency_imports(
    module_name: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Catch missing installations and incompatible imports during local setup."""
    # Keep smoke checks local: Haystack otherwise creates a user telemetry config.
    monkeypatch.setenv("HAYSTACK_TELEMETRY_ENABLED", "false")
    import_module(module_name)
