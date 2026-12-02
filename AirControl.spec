# -*- mode: python ; coding: utf-8 -*-
"""Build AirControl.exe with: python -m PyInstaller --noconfirm AirControl.spec"""

from PyInstaller.utils.hooks import collect_submodules

hidden = collect_submodules("pynput") + [
    "uvicorn.logging",
    "uvicorn.loops.auto",
    "uvicorn.protocols.http.auto",
    "uvicorn.protocols.websockets.auto",
    "uvicorn.lifespan.on",
]

a = Analysis(
    ["desktop.py"],
    pathex=[],
    binaries=[],
    datas=[("client", "client"), ("host", "host")],
    hiddenimports=hidden,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        "pandas",
        "numpy",
        "matplotlib",
        "PIL",
        "IPython",
        "pytest",
        "pyarrow",
        "tkinter",
        "notebook",
        "nbformat",
        "zmq",
        "lxml",
        "cryptography",
        "openpyxl",
        "jedi",
        "parso",
        "pygments",
    ],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="AirControl",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    icon="client/icons/icon.ico",
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
