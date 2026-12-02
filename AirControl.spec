# -*- mode: python ; coding: utf-8 -*-
"""One-folder bundle. The file other laptops run is built with:

    powershell -ExecutionPolicy Bypass -File packaging/build.ps1

That produces release/AirControl.exe. A one-file PyInstaller exe unpacks
Python into Temp and dies with "Failed to import encodings module" when
antivirus removes those files or PYTHONHOME points somewhere else.
"""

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
    [],
    exclude_binaries=True,
    name="AirControl",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    icon="client/icons/icon.ico",
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name="AirControl",
)
