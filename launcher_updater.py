import hashlib
import json
import os
import platform
import re
import shutil
import stat
import subprocess
import sys
import threading
import zipfile
from urllib.parse import urlparse

import requests


class LauncherUpdater:
    def __init__(self, base_dir, current_version, release_info, manifest_url="",
                 is_minecraft_running=None, emit_progress=None, fail_update=None,
                 on_applied=None):
        self.base_dir = base_dir
        self.current_version = str(current_version)
        self.release_info = release_info if isinstance(release_info, dict) else {}
        self.manifest_url = manifest_url
        self.is_minecraft_running = is_minecraft_running or (lambda: False)
        self.emit_progress = emit_progress or (lambda _status, _percent: None)
        self.fail_update = fail_update or (lambda _message: None)
        self.on_applied = on_applied or (lambda: None)
        self.updates_dir = os.path.join(base_dir, "_update_tmp")
        self.check_lock = threading.Lock()
        self.release_etag = None
        self.cached_result = None
        self.applying = False

    @staticmethod
    def version_parts(version):
        parts = str(version).strip().lstrip("vV").split(".")
        if not parts or any(not part.isdecimal() for part in parts):
            raise ValueError(f"Versión no válida: {version}")
        return tuple(int(part) for part in parts)

    def check(self):
        with self.check_lock:
            return self._check_locked()

    def _check_locked(self):
        try:
            release_notes = ""
            if self.manifest_url:
                manifest_url = urlparse(self.manifest_url)
                if manifest_url.scheme != "https" or not manifest_url.netloc:
                    raise ValueError("La URL del manifiesto debe usar HTTPS.")
                response = requests.get(self.manifest_url, timeout=8)
                response.raise_for_status()
                manifest = response.json()
            else:
                repository = str(
                    os.environ.get("KRAYNOR_UPDATE_REPOSITORY")
                    or self.release_info.get("repository", "")
                ).strip()
                if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repository):
                    return {
                        "ok": True,
                        "has_update": False,
                        "current_version": self.current_version,
                        "latest_version": self.current_version,
                        "notes": "Las actualizaciones se habilitarán cuando se publique el launcher en GitHub.",
                    }

                headers = {
                    "Accept": "application/vnd.github+json",
                    "User-Agent": f"KRAYNOR/{self.current_version}",
                }
                if self.release_etag:
                    headers["If-None-Match"] = self.release_etag

                release_response = requests.get(
                    f"https://api.github.com/repos/{repository}/releases/latest",
                    headers=headers,
                    timeout=8,
                )
                if release_response.status_code == 304:
                    if self.cached_result is None:
                        raise ValueError("GitHub respondió 304, pero no hay una versión en caché.")
                    return dict(self.cached_result)

                release_response.raise_for_status()
                self.release_etag = release_response.headers.get("ETag")
                release = release_response.json()
                if not isinstance(release, dict):
                    raise ValueError("GitHub devolvió información de release no válida.")
                assets = release.get("assets")
                if not isinstance(assets, list):
                    raise ValueError("El release de GitHub no contiene una lista de archivos.")

                manifest_asset = next(
                    (asset for asset in assets
                     if isinstance(asset, dict) and asset.get("name") == "version.json"),
                    None,
                )
                if not manifest_asset:
                    raise ValueError("El release de GitHub no incluye version.json.")

                manifest_url = str(manifest_asset.get("browser_download_url", "")).strip()
                parts = urlparse(manifest_url)
                if parts.scheme != "https" or not parts.netloc:
                    raise ValueError("La URL del manifiesto de GitHub no es HTTPS.")

                manifest_response = requests.get(manifest_url, headers=headers, timeout=8)
                manifest_response.raise_for_status()
                manifest = manifest_response.json()
                release_notes = str(release.get("body") or "")

            if not isinstance(manifest, dict):
                raise ValueError("El manifiesto de actualización no tiene un formato válido.")

            latest = str(manifest.get("version", "")).strip()
            if getattr(sys, "frozen", False):
                download_url = str(manifest.get("download_url", "")).strip()
                checksum = str(manifest.get("sha256", "")).strip().lower()
            else:
                download_url = str(
                    manifest.get("source_download_url") or manifest.get("download_url", "")
                ).strip()
                checksum = str(
                    manifest.get("source_sha256") or manifest.get("sha256", "")
                ).strip().lower()

            download_parts = urlparse(download_url)
            if download_parts.scheme != "https" or not download_parts.netloc:
                raise ValueError("El enlace de descarga del manifiesto debe usar HTTPS.")
            if not re.fullmatch(r"[a-f0-9]{64}", checksum):
                raise ValueError("El manifiesto no contiene un SHA-256 válido para el paquete.")

            latest_parts = self.version_parts(latest)
            current_parts = self.version_parts(self.current_version)
            count = max(len(latest_parts), len(current_parts))
            latest_padded = latest_parts + (0,) * (count - len(latest_parts))
            current_padded = current_parts + (0,) * (count - len(current_parts))

            cleanup_paths = manifest.get("cleanup_paths", [])
            if cleanup_paths is None:
                cleanup_paths = []
            if not isinstance(cleanup_paths, list) or not all(isinstance(path, str) for path in cleanup_paths):
                raise ValueError("cleanup_paths debe ser una lista de rutas.")

            result = {
                "ok": True,
                "has_update": latest_padded > current_padded,
                "current_version": self.current_version,
                "latest_version": latest,
                "notes": str(manifest.get("notes") or release_notes or "Nueva versión disponible."),
                "download_url": download_url,
                "sha256": checksum,
                "cleanup_paths": cleanup_paths,
            }
            self.cached_result = dict(result)
            return result
        except (requests.RequestException, ValueError, TypeError, KeyError) as error:
            return {
                "ok": False,
                "has_update": False,
                "current_version": self.current_version,
                "notes": f"No se pudo comprobar la actualización: {error}",
            }

    def safe_update_target(self, relative_path):
        if not isinstance(relative_path, str) or not relative_path.strip():
            raise ValueError("Las rutas de actualización deben ser relativas y no vacías.")
        normalized = relative_path.strip().replace("\\", "/")
        drive, _ = os.path.splitdrive(relative_path)
        path_parts = normalized.split("/")
        if drive or normalized.startswith("/") or any(part == ".." for part in path_parts):
            raise ValueError(f"Ruta de actualización no permitida: {relative_path}")
        target = os.path.realpath(os.path.abspath(os.path.join(self.base_dir, os.path.normpath(normalized))))
        root = os.path.realpath(self.base_dir)
        try:
            common_path = os.path.commonpath((root, target))
        except ValueError as error:
            raise ValueError(f"Ruta de actualización no permitida: {relative_path}") from error
        if os.path.normcase(common_path) != os.path.normcase(root):
            raise ValueError(f"Ruta de actualización fuera del launcher: {relative_path}")
        top_level = normalized.replace("\\", "/").split("/", 1)[0].casefold()
        return target, top_level

    def apply(self, download_url, cleanup_paths=None, sha256=""):
        if self.is_minecraft_running():
            return {"ok": False, "waiting": True, "msg": "La actualización esperará a que Minecraft se cierre."}
        if self.applying:
            return {"ok": False, "waiting": True, "msg": "La actualización ya está en curso."}
        self.applying = True
        threading.Thread(
            target=self._run_update,
            args=(download_url, cleanup_paths, sha256),
            daemon=True,
        ).start()
        return "Descargando y aplicando nueva versión..."

    def _run_update(self, download_url, cleanup_paths, sha256):
        try:
            download_parts = urlparse(str(download_url or "").strip())
            if download_parts.scheme != "https" or not download_parts.netloc:
                raise ValueError("El enlace de actualización debe usar HTTPS.")
            expected_sha256 = str(sha256 or "").strip().lower()
            if not re.fullmatch(r"[a-f0-9]{64}", expected_sha256):
                raise ValueError("No se puede actualizar: falta un SHA-256 válido del paquete.")

            protected = {"minecraft_data", "music", "launcher_config.json", "instances.json", "_update_tmp"}
            requested_cleanup_paths = cleanup_paths if isinstance(cleanup_paths, list) else []
            cleanup_targets = []
            for relative_path in requested_cleanup_paths:
                target, top_level = self.safe_update_target(relative_path)
                if top_level not in protected:
                    cleanup_targets.append(target)

            os.makedirs(self.updates_dir, exist_ok=True)

            if getattr(sys, "frozen", False):
                if platform.system() != "Windows":
                    raise RuntimeError("La sustitución automática solo está habilitada en Windows.")

                staged_exe = os.path.join(self.updates_dir, "KRAYNOR.new.exe")
                digest = hashlib.sha256()
                with requests.get(str(download_url).strip(), stream=True, timeout=60) as response:
                    response.raise_for_status()
                    if urlparse(response.url).scheme != "https":
                        raise ValueError("La descarga redirigió a una conexión no segura.")
                    total = int(response.headers.get("content-length", 0))
                    downloaded = 0
                    with open(staged_exe + ".part", "wb") as file:
                        for chunk in response.iter_content(chunk_size=1024 * 1024):
                            if not chunk:
                                continue
                            downloaded += len(chunk)
                            if downloaded > 1_500_000_000:
                                raise ValueError("El ejecutable supera el tamaño máximo permitido.")
                            file.write(chunk)
                            digest.update(chunk)
                            if total:
                                self.emit_progress("Descargando nueva versión...", min(75, 15 + int(downloaded / total * 60)))

                if digest.hexdigest().lower() != expected_sha256:
                    raise ValueError("La verificación SHA-256 del ejecutable falló.")
                os.replace(staged_exe + ".part", staged_exe)

                helper_path = os.path.join(self.updates_dir, "replace_launcher.ps1")
                helper_script = r'''param([int]$ProcessId, [string]$StagedExecutable, [string]$TargetExecutable, [string]$UpdateDirectory)
$ErrorActionPreference = 'Stop'
$backup = "$TargetExecutable.backup"
try {
    Wait-Process -Id $ProcessId -ErrorAction SilentlyContinue
    Move-Item -LiteralPath $TargetExecutable -Destination $backup -Force
    try {
        Move-Item -LiteralPath $StagedExecutable -Destination $TargetExecutable -Force
        Start-Process -FilePath $TargetExecutable -WorkingDirectory (Split-Path -Parent $TargetExecutable)
    } catch {
        Move-Item -LiteralPath $backup -Destination $TargetExecutable -Force
        Start-Process -FilePath $TargetExecutable -WorkingDirectory (Split-Path -Parent $TargetExecutable)
        throw
    }
    Remove-Item -LiteralPath $backup -Force -ErrorAction SilentlyContinue
} catch {
    Set-Content -LiteralPath (Join-Path $env:TEMP 'KRAYNOR-update-error.txt') -Value $_.Exception.Message
} finally {
    Start-Sleep -Seconds 2
    Remove-Item -LiteralPath $UpdateDirectory -Recurse -Force -ErrorAction SilentlyContinue
}
'''
                with open(helper_path, "w", encoding="utf-8") as file:
                    file.write(helper_script)

                powershell = shutil.which("powershell.exe") or "powershell.exe"
                flags = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
                subprocess.Popen(
                    [powershell, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", helper_path,
                     "-ProcessId", str(os.getpid()), "-StagedExecutable", staged_exe,
                     "-TargetExecutable", sys.executable, "-UpdateDirectory", self.updates_dir],
                    cwd=self.base_dir,
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    creationflags=flags,
                )
                self.emit_progress("Actualización lista. Reiniciando el launcher...", 100)
                os._exit(0)

            zip_path = os.path.join(self.updates_dir, "update_package.zip")
            temp_zip_path = zip_path + ".part"
            digest = hashlib.sha256()
            with requests.get(str(download_url).strip(), stream=True, timeout=60) as response:
                response.raise_for_status()
                if urlparse(response.url).scheme != "https":
                    raise ValueError("La descarga redirigió a una conexión no segura.")
                total = int(response.headers.get("content-length", 0))
                downloaded = 0
                with open(temp_zip_path, "wb") as file:
                    for chunk in response.iter_content(chunk_size=16384):
                        if chunk:
                            file.write(chunk)
                            digest.update(chunk)
                            downloaded += len(chunk)
                            if total:
                                self.emit_progress("Descargando paquete...", min(75, 15 + int(downloaded / total * 60)))

            if digest.hexdigest().lower() != expected_sha256:
                raise ValueError("La verificación SHA-256 del paquete de actualización falló.")
            os.replace(temp_zip_path, zip_path)

            self.emit_progress("Validando paquete de actualización...", 78)
            with zipfile.ZipFile(zip_path, "r") as archive:
                bad_member = archive.testzip()
                if bad_member:
                    raise ValueError(f"El ZIP está dañado: {bad_member}")

                archive_members = []
                for member in archive.infolist():
                    member_name = member.filename.rstrip("/\\")
                    if not member_name or member_name in (".", ".."):
                        continue
                    destination, top_level = self.safe_update_target(member_name)
                    if top_level in protected:
                        continue
                    mode = member.external_attr >> 16
                    if stat.S_ISLNK(mode):
                        raise ValueError(f"El ZIP contiene un enlace no permitido: {member.filename}")
                    archive_members.append((member, destination))

                self.emit_progress("Borrando archivos de versión anterior...", 82)
                for target in cleanup_targets:
                    if os.path.islink(target) or os.path.isfile(target):
                        os.remove(target)
                    elif os.path.isdir(target):
                        shutil.rmtree(target)

                self.emit_progress("Extrayendo nueva versión...", 90)
                for member, destination in archive_members:
                    if member.is_dir():
                        os.makedirs(destination, exist_ok=True)
                    else:
                        os.makedirs(os.path.dirname(destination), exist_ok=True)
                        with archive.open(member) as source, open(destination, "wb") as target:
                            shutil.copyfileobj(source, target)

            shutil.rmtree(self.updates_dir)
            self.emit_progress("Actualización aplicada! Reiniciando...", 100)
            subprocess.Popen([sys.executable, os.path.join(self.base_dir, "main.py")], cwd=self.base_dir)
            os._exit(0)
        except (OSError, requests.RequestException, zipfile.BadZipFile, ValueError, RuntimeError) as error:
            self.applying = False
            if os.path.isdir(self.updates_dir):
                shutil.rmtree(self.updates_dir, ignore_errors=True)
            self.fail_update(f"Error al actualizar: {error}")
