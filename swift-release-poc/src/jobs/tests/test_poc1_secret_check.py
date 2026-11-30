import poc1_secret_check as job
import pytest

SECRET = "synthetic-value-xyz"


class PermissionDenied(Exception):
    pass


class ResourceDoesNotExist(Exception):
    pass


def run(capsys, getter):
    code = job.main(["--scope", "swift-poc", "--key", "demo-key"], get_secret=getter)
    out = capsys.readouterr()
    return code, out.out + out.err


def test_ok(capsys):
    seen = {}

    def getter(scope, key):
        seen["args"] = (scope, key)
        return SECRET

    code, text = run(capsys, getter)
    assert code == 0
    assert text.strip() == "SECRET_READ=OK"
    assert seen["args"] == ("swift-poc", "demo-key")
    assert SECRET not in text


@pytest.mark.parametrize(
    "exc,reason",
    [
        (ResourceDoesNotExist(f"Secret does not exist {SECRET}"), "missing"),
        (PermissionDenied(f"no READ {SECRET}"), "denied"),
        (RuntimeError("User does not have READ permission on scope"), "denied"),
        (RuntimeError("something else"), "missing"),
    ],
)
def test_failures(capsys, exc, reason):
    def getter(scope, key):
        raise exc

    code, text = run(capsys, getter)
    assert code == 1
    assert text.strip() == f"SECRET_READ=FAILED reason={reason}"
    assert SECRET not in text


@pytest.mark.parametrize("value", ["", "   ", None])
def test_empty(capsys, value):
    code, text = run(capsys, lambda s, k: value)
    assert code == 1
    assert text.strip() == "SECRET_READ=FAILED reason=empty"


def test_classify_reason():
    assert job.classify_error(PermissionDenied("x")) == "denied"
    assert job.classify_error(ResourceDoesNotExist("x")) == "missing"


def test_script_entry_does_not_exit_on_success(capsys):
    job.run_as_script(["--scope", "s", "--key", "k"], get_secret=lambda s, k: SECRET)  # no raise
    assert capsys.readouterr().out.strip() == "SECRET_READ=OK"


def test_script_entry_exits_nonzero_on_failure(capsys):
    with pytest.raises(SystemExit) as e:
        job.run_as_script(["--scope", "s", "--key", "k"], get_secret=lambda s, k: "")
    assert e.value.code == 1
