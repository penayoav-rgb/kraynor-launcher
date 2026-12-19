import base64
import hashlib
import ipaddress
import json
import os
import platform
import re
import shutil
import socket
import stat
import subprocess
import sys
import threading
import time
import uuid
import webbrowser
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from urllib.parse import quote, urlparse

import requests
import webview
import minecraft_launcher_lib

from launcher_updater import LauncherUpdater

def _resource_dir():
    if getattr(sys, "frozen", False):
        return getattr(sys, "_MEIPASS", os.path.dirname(sys.executable))
    return os.path.dirname(os.path.abspath(__file__))


def _load_release_info():
    filename = "build-info.json" if getattr(sys, "frozen", False) else "version.json"
    info_path = os.path.join(_resource_dir(), filename)
    try:
        with open(info_path, "r", encoding="utf-8-sig") as file:
            data = json.load(file)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


RELEASE_INFO = _load_release_info()
LAUNCHER_VERSION = str(RELEASE_INFO.get("version", "2.4.0"))
UPDATE_MANIFEST_URL = os.environ.get("KRAYNOR_UPDATE_URL", "")
SUPABASE_URL = "https://napaejcaeimclnlpwoyj.supabase.co"
SUPABASE_PUBLISHABLE_KEY = "sb_publishable_6OtEDTd4L-VaNszjN6ZW6w_6ITkq1_Z"

window = None


class LauncherAPI:
    def __init__(self):
        self._social_session = None
        self._minecraft_lock = threading.Lock()
        self._minecraft_processes = []
        self._minecraft_launches = 0
        self._launcher_update_applying = False
        self._update_check_lock = threading.Lock()
        self._update_release_etag = None
        self._update_cached_result = None
        self.resource_dir = _resource_dir()
        if getattr(sys, "frozen", False):
            self.base_dir = os.path.dirname(sys.executable)
        else:
            self.base_dir = os.path.dirname(os.path.abspath(__file__))
        self.mc_dir = os.path.join(self.base_dir, "minecraft_data")
        self.skins_dir = os.path.join(self.mc_dir, "skins")
        self.instances_file = os.path.join(self.base_dir, "instances.json")
        self.updates_dir = os.path.join(self.base_dir, "_update_tmp")
        self.launcher_updater = LauncherUpdater(
            base_dir=self.base_dir,
            current_version=LAUNCHER_VERSION,
            release_info=RELEASE_INFO,
            manifest_url=UPDATE_MANIFEST_URL,
            is_minecraft_running=self.is_minecraft_running,
            emit_progress=lambda status, percent: self._emit_update_progress(status, percent),
            fail_update=lambda message: self._report_launcher_update_failure(message),
        )
        os.makedirs(self.mc_dir, exist_ok=True)
        os.makedirs(os.path.join(self.mc_dir, "mods"), exist_ok=True)
        os.makedirs(self.skins_dir, exist_ok=True)
        os.makedirs(os.path.join(self.base_dir, "music"), exist_ok=True)

        if not os.path.exists(self.instances_file):
            default_instances = [
                {"id": "1", "name": "Actual 26.4", "version": "26.4", "ram": 4},
                {"id": "2", "name": "Survival 1.21.4", "version": "1.21.4", "ram": 4},
                {"id": "3", "name": "PvP 1.8.9", "version": "1.8.9", "ram": 4},
            ]
            with open(self.instances_file, "w", encoding="utf-8") as f:
                json.dump(default_instances, f, indent=2)

        if "--installed" in sys.argv:
            self.save_config({
                "setup_complete": True,
                "install_path": self.base_dir,
            })

    def get_launcher_meta(self):
        return {
            "launcher_version": LAUNCHER_VERSION,
            "launcher_name": "Kraynor",
            "author": "Yoav",
        }

    def _default_config(self):
        return {
            "username": "Jugador123",
            "account_mode": "offline",
            "logged_in": False,
            "version": "26.4",
            "ram": 4,
            "volume": 0.5,
            "hide_tutorial": False,
            "skin_path": None,
            "skin_preview_username": None,
            "music_library": [],
            "music_playlists": [],
            "music_favorites": [],
            "social_friend_preferences": {},
            "setup_complete": False,
            "language": "es",
            "install_path": os.path.join(self.base_dir, "KRAYNOR"),
            "setup_profile": "recommended",
            "loader": "vanilla",
        }

    def get_config(self):
        config_path = os.path.join(self.base_dir, "launcher_config.json")
        if not os.path.exists(config_path):
            default_cfg = self._default_config()
            with open(config_path, "w", encoding="utf-8") as f:
                json.dump(default_cfg, f, indent=2)
            return default_cfg
        try:
            with open(config_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                if not isinstance(data, dict):
                    return self._default_config()
                return {**self._default_config(), **data}
        except (OSError, json.JSONDecodeError):
            return self._default_config()

    def get_setup_status(self):
        config = self.get_config()
        default_path = os.path.join(self.base_dir, "KRAYNOR")
        saved_path = str(config.get("install_path") or "").strip()
        install_path = default_path if not saved_path or saved_path == self.base_dir else saved_path
        folders = [
            os.path.join(install_path, "Minecraft"),
            os.path.join(install_path, "Mods"),
            os.path.join(install_path, "Music"),
            os.path.join(install_path, "Servers"),
            os.path.join(install_path, "Profiles"),
        ]
        return {
            "complete": bool(config.get("setup_complete")),
            "language": str(config.get("language") or "es"),
            "install_path": install_path,
            "profile": str(config.get("setup_profile") or "recommended"),
            "folders": folders,
        }

    def open_install_folder(self, install_path):
        clean_path = os.path.abspath(os.path.expandvars(os.path.expanduser(str(install_path or "").strip())))
        if not clean_path:
            return {"ok": False, "msg": "No se indicó una carpeta válida."}
        try:
            os.makedirs(clean_path, exist_ok=True)
            if hasattr(os, "startfile"):
                os.startfile(clean_path)
            else:
                subprocess.Popen(["xdg-open", clean_path])
            return {"ok": True, "msg": "Carpeta abierta."}
        except (OSError, ValueError) as error:
            return {"ok": False, "msg": f"No se pudo abrir la carpeta: {error}"}

    def prepare_launcher_setup(self, install_path, language, profile, components):
        clean_language = str(language or "es").strip().lower()
        if clean_language not in {"es", "en", "pt"}:
            return {"ok": False, "msg": "El idioma seleccionado no está disponible."}
        clean_profile = str(profile or "recommended").strip().lower()
        if clean_profile not in {"recommended", "gaming", "minimal"}:
            return {"ok": False, "msg": "El tipo de instalación no es válido."}
        clean_path = os.path.abspath(os.path.expandvars(os.path.expanduser(str(install_path or "").strip())))
        if not clean_path:
            return {"ok": False, "msg": "Selecciona una carpeta de instalación."}

        selected_components = components if isinstance(components, list) else []
        allowed_components = {"minecraft", "mods", "music", "servers", "profiles"}
        selected_components = [item for item in selected_components if item in allowed_components]
        if clean_profile == "minimal":
            selected_components = ["minecraft", "profiles"]

        try:
            os.makedirs(clean_path, exist_ok=True)
            folder_map = {
                "minecraft": ("Minecraft", "minecraft_data"),
                "mods": ("Mods", "minecraft_data/mods"),
                "music": ("Music", "music"),
                "servers": ("Servers", "local_servers"),
                "profiles": ("Profiles", "profiles"),
            }
            created = []
            for component in selected_components:
                folder_name, legacy_suffix = folder_map[component]
                target = os.path.join(clean_path, folder_name)
                os.makedirs(target, exist_ok=True)
                created.append(target)
                if component in {"minecraft", "mods", "music", "servers"}:
                    os.makedirs(os.path.join(self.base_dir, legacy_suffix), exist_ok=True)

            self.save_config({
                "setup_complete": True,
                "language": clean_language,
                "install_path": clean_path,
                "setup_profile": clean_profile,
            })
            return {
                "ok": True,
                "msg": "KRAYNOR quedó instalado y listo para usar.",
                "install_path": clean_path,
                "language": clean_language,
                "folders": created,
            }
        except (OSError, ValueError) as error:
            return {"ok": False, "msg": f"No se pudo preparar la instalación: {error}"}

    def save_config(self, partial_data):
        config_path = os.path.join(self.base_dir, "launcher_config.json")
        current = self.get_config()
        if isinstance(partial_data, dict):
            current.update(partial_data)
        with open(config_path, "w", encoding="utf-8") as f:
            json.dump(current, f, indent=2)
        return current

    def login_account(self, username, account_mode):
        clean_user = (username or "").strip()
        if not clean_user:
            return {"ok": False, "msg": "Escribe un nombre antes de iniciar sesión."}
        clean_mode = str(account_mode or "offline").strip().lower()
        if clean_mode == "premium":
            return {
                "ok": False,
                "msg": "El inicio de sesión con Microsoft aún no está disponible. Elige No-Premium (Offline).",
            }
        if clean_mode != "offline":
            return {"ok": False, "msg": "El modo de cuenta seleccionado no es válido."}
        cfg = self.save_config({
            "username": clean_user,
            "account_mode": clean_mode,
            "logged_in": True,
        })
        modo_texto = "Premium" if cfg["account_mode"] == "premium" else "No-Premium"
        return {
            "ok": True,
            "msg": f"Sesión iniciada como {cfg['username']} ({modo_texto})",
            "config": cfg,
        }

    def get_social_config(self):
        publishable_key = SUPABASE_PUBLISHABLE_KEY.strip()
        if not SUPABASE_URL.strip():
            message = "Falta la URL del proyecto de Supabase en main.py."
        elif not publishable_key or publishable_key == "PEGA_AQUI_TU_CLAVE_PUBLISHABLE":
            message = "Pega la clave Publishable de Supabase en SUPABASE_PUBLISHABLE_KEY."
        elif publishable_key.startswith(("http://", "https://")):
            message = "SUPABASE_PUBLISHABLE_KEY debe contener la clave Publishable, no la URL del proyecto."
        elif publishable_key.startswith("sb_secret_"):
            message = "Usa la clave Publishable; no uses una clave Secret/service_role."
        else:
            message = ""
        return {
            "configured": not message,
            "message": message,
        }

    def _social_request(self, method, path, body=None, params=None, auth_required=True, prefer=None):
        config = self.get_social_config()
        if not config["configured"]:
            raise RuntimeError(config["message"])

        headers = {
            "apikey": SUPABASE_PUBLISHABLE_KEY.strip(),
            "Accept": "application/json",
        }
        if body is not None:
            headers["Content-Type"] = "application/json"
        if auth_required:
            headers["Authorization"] = f"Bearer {self._social_access_token()}"
        if prefer:
            headers["Prefer"] = prefer

        response = requests.request(
            method,
            f"{SUPABASE_URL}{path}",
            headers=headers,
            params=params,
            json=body,
            timeout=(5, 15),
        )
        if not response.ok:
            try:
                error_data = response.json()
            except ValueError:
                error_data = {}
            if not isinstance(error_data, dict):
                error_data = {}
            detail = (
                error_data.get("msg")
                or error_data.get("message")
                or error_data.get("error_description")
                or error_data.get("error")
                or response.text
                or f"HTTP {response.status_code}"
            )
            if (
                response.status_code == 400
                and path == "/auth/v1/token?grant_type=password"
                and str(detail).strip().lower() == "invalid login credentials"
            ):
                raise RuntimeError(
                    "El correo o la contraseña no coinciden con una cuenta de KRAYNOR. "
                    "Si todavía no tienes una, usa «Crear cuenta»; si acabas de registrarte, "
                    "confirma primero tu correo."
                )
            if response.status_code == 404 and (
                "launcher_suggestion" in path
                or "launcher_admin" in path
                or "prohibited_content" in path
            ):
                raise RuntimeError(
                    "Las funciones sociales aún no están configuradas en Supabase. Ejecuta el archivo "
                    "supabase_suggestions.sql en el SQL Editor del proyecto."
                )
            if response.status_code == 401 and "invalid api key" in str(detail).lower():
                raise RuntimeError(
                    "Supabase rechazó la clave API. Verifica que SUPABASE_PUBLISHABLE_KEY "
                    "contenga la clave Publishable del proyecto, no su URL."
                )
            raise RuntimeError(f"Supabase respondió {response.status_code}: {detail}")
        if response.status_code in (204, 205) or not response.content:
            return None
        try:
            return response.json()
        except ValueError as error:
            raise RuntimeError("Supabase devolvió una respuesta JSON no válida.") from error

    def _social_access_token(self):
        if not self._social_session:
            raise RuntimeError("Inicia sesión en Amigos para continuar.")

        expires_at = self._social_session.get("expires_at", 0)
        if expires_at and time.time() >= expires_at - 60:
            refresh_token = self._social_session.get("refresh_token")
            if not refresh_token:
                self._social_session = None
                raise RuntimeError("La sesión de Amigos expiró. Inicia sesión otra vez.")
            refreshed = self._social_request(
                "POST",
                "/auth/v1/token?grant_type=refresh_token",
                body={"refresh_token": refresh_token},
                auth_required=False,
            )
            self._store_social_session(refreshed)

        access_token = self._social_session.get("access_token")
        if not access_token:
            self._social_session = None
            raise RuntimeError("No se pudo renovar la sesión de Amigos. Inicia sesión otra vez.")
        return access_token

    def _store_social_session(self, session_data):
        session = dict(session_data)
        session["expires_at"] = time.time() + float(session.get("expires_in", 3600))
        self._social_session = session

    def _social_ensure_profile(self, user):
        if not isinstance(user, dict) or not user.get("id"):
            raise RuntimeError("Supabase no devolvió el perfil de la cuenta.")
        user_id = str(uuid.UUID(user["id"]))
        profiles = self._social_request(
            "GET",
            "/rest/v1/profiles",
            params={"select": "id,username,display_name,bio,last_seen_at", "id": f"eq.{user_id}"},
        )
        if profiles:
            return profiles[0]

        metadata = user.get("user_metadata") or {}
        username = str(metadata.get("username") or "").strip().lower()
        if not re.fullmatch(r"[a-z0-9_]{3,16}", username):
            raise RuntimeError("La cuenta no tiene un nickname válido. Regístrate de nuevo con uno de 3 a 16 caracteres.")
        display_name = str(metadata.get("display_name") or username).strip()[:32]
        created = self._social_request(
            "POST",
            "/rest/v1/profiles",
            body={
                "id": user_id,
                "username": username,
                "display_name": display_name,
            },
            prefer="return=representation",
        )
        if not created:
            raise RuntimeError("No se pudo crear el perfil de Amigos.")
        return created[0]

    def social_sign_up(self, email, password, username, display_name=""):
        clean_email = (email or "").strip().lower()
        clean_username = (username or "").strip().lower()
        clean_display_name = (display_name or "").strip()[:32] or clean_username
        if not re.fullmatch(r"[a-z0-9_]{3,16}", clean_username):
            raise ValueError("El nickname debe tener de 3 a 16 caracteres: letras sin acentos, números o guion bajo.")
        if len(password or "") < 8:
            raise ValueError("La contraseña debe tener al menos 8 caracteres.")

        result = self._social_request(
            "POST",
            "/auth/v1/signup",
            body={
                "email": clean_email,
                "password": password,
                "data": {"username": clean_username, "display_name": clean_display_name},
            },
            auth_required=False,
        )
        session = result.get("session") if isinstance(result, dict) else None
        if not session and isinstance(result, dict) and result.get("access_token"):
            session = result
        if not session:
            return {
                "ok": True,
                "needs_email_confirmation": True,
                "msg": "Cuenta creada. Confirma tu correo y después inicia sesión.",
            }

        if "user" not in session and isinstance(result, dict):
            session = {**session, "user": result.get("user")}
        self._store_social_session(session)
        profile = self._social_ensure_profile(session.get("user") or result.get("user"))
        self.social_update_presence()
        return {"ok": True, "logged_in": True, "profile": profile}

    def social_login(self, email, password):
        result = self._social_request(
            "POST",
            "/auth/v1/token?grant_type=password",
            body={"email": (email or "").strip().lower(), "password": password},
            auth_required=False,
        )
        if not isinstance(result, dict) or not result.get("access_token"):
            raise RuntimeError("Supabase no devolvió una sesión válida.")
        self._store_social_session(result)
        profile = self._social_ensure_profile(result.get("user"))
        self.social_update_presence()
        return {"ok": True, "profile": profile}

    def social_get_session(self):
        if not self._social_session:
            return {"logged_in": False}
        user = self._social_session.get("user")
        profile = self._social_ensure_profile(user)
        return {"logged_in": True, "profile": profile}

    def social_logout(self):
        if self._social_session:
            try:
                self._social_request("POST", "/auth/v1/logout", body={})
            finally:
                self._social_session = None
        return {"ok": True}

    def social_search_user(self, username):
        clean_username = (username or "").strip().lower()
        if not re.fullmatch(r"[a-z0-9_]{3,16}", clean_username):
            raise ValueError("Escribe un nickname válido de 3 a 16 caracteres.")
        profiles = self._social_request(
            "GET",
            "/rest/v1/profiles",
            params={
                "select": "id,username,display_name,bio,last_seen_at",
                "username": f"eq.{clean_username}",
                "limit": "1",
            },
        )
        return profiles[0] if profiles else None

    def social_send_friend_request(self, username):
        target = self.social_search_user(username)
        if not target:
            raise ValueError("No se encontró ese jugador.")
        user_id = self._social_session["user"]["id"]
        if target["id"] == user_id:
            raise ValueError("No puedes enviarte una solicitud a ti mismo.")
        self._social_request(
            "POST",
            "/rest/v1/friend_requests",
            body={"sender_id": user_id, "receiver_id": target["id"]},
            prefer="return=minimal",
        )
        return {"ok": True, "msg": f"Solicitud enviada a {target['username']}."}

    def social_get_friend_data(self):
        user_id = str(uuid.UUID(self._social_session["user"]["id"]))
        requests_list = self._social_request(
            "GET",
            "/rest/v1/friend_requests",
            params={
                "select": "id,sender_id,receiver_id,status,created_at",
                "or": f"(sender_id.eq.{user_id},receiver_id.eq.{user_id})",
                "order": "created_at.desc",
            },
        )
        other_ids = sorted({
            row["receiver_id"] if row["sender_id"] == user_id else row["sender_id"]
            for row in requests_list
        })
        profiles = []
        if other_ids:
            profiles = self._social_request(
                "GET",
                "/rest/v1/profiles",
                params={
                    "select": "id,username,display_name,bio,last_seen_at",
                    "id": f"in.({','.join(other_ids)})",
                },
            )
        profiles_by_id = {profile["id"]: profile for profile in profiles}
        incoming, outgoing, friends = [], [], []
        for row in requests_list:
            other_id = row["receiver_id"] if row["sender_id"] == user_id else row["sender_id"]
            item = {**row, "profile": profiles_by_id.get(other_id)}
            if row["status"] == "accepted":
                friends.append(item)
            elif row["status"] == "pending" and row["receiver_id"] == user_id:
                incoming.append(item)
            elif row["status"] == "pending" and row["sender_id"] == user_id:
                outgoing.append(item)
        return {"incoming": incoming, "outgoing": outgoing, "friends": friends}

    def social_get_suggestions(self):
        suggestions = self._social_request(
            "POST",
            "/rest/v1/rpc/get_launcher_suggestions",
            body={},
        )
        if not isinstance(suggestions, list):
            raise RuntimeError("Supabase devolvió una lista de sugerencias no válida.")
        return suggestions

    def social_submit_suggestion(self, title, details, category):
        clean_title = (title or "").strip()
        clean_details = (details or "").strip()
        clean_category = (category or "").strip().lower()
        allowed_categories = {
            "launcher", "mods", "modpacks", "shaders",
            "servers", "friends", "music", "other",
        }
        if not 5 <= len(clean_title) <= 80:
            raise ValueError("El título debe tener entre 5 y 80 caracteres.")
        if not 10 <= len(clean_details) <= 500:
            raise ValueError("Describe la idea con 10 a 500 caracteres.")
        if clean_category not in allowed_categories:
            raise ValueError("Selecciona una categoría válida para la sugerencia.")

        result = self._social_request(
            "POST",
            "/rest/v1/rpc/submit_launcher_suggestion",
            body={
                "p_title": clean_title,
                "p_details": clean_details,
                "p_category": clean_category,
            },
        )
        if not isinstance(result, dict) or not isinstance(result.get("ok"), bool):
            raise RuntimeError("Supabase devolvió una respuesta de moderación no válida.")
        return result

    def social_vote_suggestion(self, suggestion_id):
        try:
            suggestion_uuid = str(uuid.UUID(suggestion_id))
        except (ValueError, TypeError, AttributeError) as error:
            raise ValueError("El identificador de la sugerencia no es válido.") from error
        voted = self._social_request(
            "POST",
            "/rest/v1/rpc/toggle_launcher_suggestion_vote",
            body={"p_suggestion_id": suggestion_uuid},
        )
        if not isinstance(voted, bool):
            raise RuntimeError("Supabase devolvió una respuesta de voto no válida.")
        return {"voted": voted}

    def social_get_admin_dashboard(self):
        dashboard = self._social_request(
            "POST",
            "/rest/v1/rpc/get_launcher_admin_dashboard",
            body={},
        )
        if not isinstance(dashboard, dict) or not isinstance(dashboard.get("authorized"), bool):
            raise RuntimeError("Supabase devolvió un panel de administración no válido.")
        if dashboard["authorized"]:
            if dashboard.get("role") not in ("owner", "moderator"):
                raise RuntimeError("Supabase devolvió un rol administrativo no válido.")
            if any(
                not isinstance(dashboard.get(key), list)
                for key in (
                    "pending_suggestions",
                    "pending_events",
                    "administrators",
                    "suspended_accounts",
                )
            ):
                raise RuntimeError("Supabase devolvió listas de administración no válidas.")
        return dashboard

    def social_admin_set_suggestion_status(self, suggestion_id, status):
        try:
            suggestion_uuid = str(uuid.UUID(suggestion_id))
        except (ValueError, TypeError, AttributeError) as error:
            raise ValueError("El identificador de la sugerencia no es válido.") from error
        if status not in ("approved", "rejected"):
            raise ValueError("El estado de moderación no es válido.")
        result = self._social_request(
            "POST",
            "/rest/v1/rpc/admin_set_launcher_suggestion_status",
            body={"p_suggestion_id": suggestion_uuid, "p_status": status},
        )
        if result is not True:
            raise RuntimeError("Supabase no confirmó el cambio de estado de la sugerencia.")
        return {"ok": True}

    def social_admin_review_event(self, event_id, review_status, moderator_note=""):
        try:
            event_uuid = str(uuid.UUID(event_id))
        except (ValueError, TypeError, AttributeError) as error:
            raise ValueError("El identificador del evento no es válido.") from error
        if review_status not in ("reviewed", "dismissed"):
            raise ValueError("El estado de revisión no es válido.")
        clean_note = (moderator_note or "").strip()
        if len(clean_note) > 500:
            raise ValueError("La nota de revisión no puede superar 500 caracteres.")
        result = self._social_request(
            "POST",
            "/rest/v1/rpc/admin_review_launcher_event",
            body={
                "p_event_id": event_uuid,
                "p_review_status": review_status,
                "p_moderator_note": clean_note,
            },
        )
        if result is not True:
            raise RuntimeError("Supabase no confirmó la revisión del evento.")
        return {"ok": True}

    def social_admin_set_moderator(self, user_id, is_moderator):
        try:
            user_uuid = str(uuid.UUID(user_id))
        except (ValueError, TypeError, AttributeError) as error:
            raise ValueError("El UUID de la cuenta no es válido.") from error
        if not isinstance(is_moderator, bool):
            raise ValueError("La acción de administración no es válida.")
        result = self._social_request(
            "POST",
            "/rest/v1/rpc/admin_set_launcher_moderator",
            body={"p_user_id": user_uuid, "p_is_moderator": is_moderator},
        )
        if result is not True:
            raise RuntimeError("Supabase no confirmó el cambio de permisos.")
        return {"ok": True}

    def social_admin_set_suspension(self, user_id, suspended, reason=""):
        try:
            user_uuid = str(uuid.UUID(user_id))
        except (ValueError, TypeError, AttributeError) as error:
            raise ValueError("El UUID de la cuenta no es válido.") from error
        if not isinstance(suspended, bool):
            raise ValueError("La acción de suspensión no es válida.")
        clean_reason = (reason or "").strip()
        if suspended and not 1 <= len(clean_reason) <= 500:
            raise ValueError("Escribe un motivo de suspensión de 1 a 500 caracteres.")
        result = self._social_request(
            "POST",
            "/rest/v1/rpc/admin_set_launcher_social_suspension",
            body={
                "p_user_id": user_uuid,
                "p_suspended": suspended,
                "p_reason": clean_reason,
            },
        )
        if result is not True:
            raise RuntimeError("Supabase no confirmó el cambio de suspensión.")
        return {"ok": True}

    def social_respond_to_request(self, request_id, accept):
        request_uuid = str(uuid.UUID(request_id))
        self._social_request(
            "POST",
            "/rest/v1/rpc/respond_to_friend_request",
            body={"p_request_id": request_uuid, "p_accept": bool(accept)},
        )
        return {"ok": True}

    def social_cancel_friend_request(self, request_id):
        request_uuid = str(uuid.UUID(request_id))
        user_id = str(uuid.UUID(self._social_session["user"]["id"]))
        self._social_request(
            "DELETE",
            "/rest/v1/friend_requests",
            params={
                "id": f"eq.{request_uuid}",
                "sender_id": f"eq.{user_id}",
                "status": "eq.pending",
            },
            prefer="return=minimal",
        )
        return {"ok": True}

    def social_update_presence(self):
        user_id = str(uuid.UUID(self._social_session["user"]["id"]))
        self._social_request(
            "PATCH",
            "/rest/v1/profiles",
            params={"id": f"eq.{user_id}"},
            body={"last_seen_at": datetime.now(timezone.utc).isoformat()},
            prefer="return=minimal",
        )
        return {"ok": True}

    def social_get_messages(self, friend_id):
        friend_uuid = str(uuid.UUID(friend_id))
        user_id = str(uuid.UUID(self._social_session["user"]["id"]))
        messages = self._social_request(
            "GET",
            "/rest/v1/messages",
            params={
                "select": "id,sender_id,recipient_id,body,created_at",
                "or": (
                    f"(and(sender_id.eq.{user_id},recipient_id.eq.{friend_uuid}),"
                    f"and(sender_id.eq.{friend_uuid},recipient_id.eq.{user_id}))"
                ),
                "order": "created_at.asc",
                "limit": "100",
            },
        )
        return messages

    def social_send_message(self, friend_id, body):
        friend_uuid = str(uuid.UUID(friend_id))
        clean_body = (body or "").strip()
        if not clean_body or len(clean_body) > 2000:
            raise ValueError("El mensaje debe tener entre 1 y 2000 caracteres.")
        moderation = self._social_request(
            "POST",
            "/rest/v1/rpc/check_and_log_prohibited_content",
            body={"p_content": clean_body, "p_context": "chat"},
        )
        if not isinstance(moderation, dict) or not isinstance(moderation.get("blocked"), bool):
            raise RuntimeError("Supabase devolvió una respuesta de moderación no válida.")
        if moderation["blocked"]:
            return {
                "ok": False,
                "blocked": True,
                "msg": moderation.get("msg") or "El mensaje fue bloqueado y enviado a revisión manual.",
            }
        self._social_request(
            "POST",
            "/rest/v1/messages",
            body={
                "sender_id": self._social_session["user"]["id"],
                "recipient_id": friend_uuid,
                "body": clean_body,
            },
            prefer="return=minimal",
        )
        return {"ok": True}

    # --- TODAS LAS VERSIONES ACTUALES DE MINECRAFT ---
    def get_available_minecraft_versions(self):
        try:
            v_list = minecraft_launcher_lib.utils.get_version_list()
            return [version["id"] for version in v_list if version.get("id")]
        except (requests.RequestException, OSError, ValueError):
            return []

    def open_official_game(self, game):
        official_pages = {
            "optifine": "https://optifine.net/downloads",
        }
        url = official_pages.get(str(game or "").strip().lower())
        if not url:
            return {"ok": False, "msg": "La opción solicitada no es válida."}
        try:
            if not webbrowser.open(url):
                return {"ok": False, "msg": "No se pudo abrir el navegador predeterminado."}
            return {"ok": True, "msg": "Se abrió el sitio oficial en el navegador."}
        except OSError as error:
            return {"ok": False, "msg": f"No se pudo abrir el sitio oficial: {error}"}

    # --- AUTOACTUALIZADOR DEL LAUNCHER ---
    def check_launcher_update(self):
        return self.launcher_updater.check()

    def _check_launcher_update_locked(self):
        try:
            release_notes = ""
            if UPDATE_MANIFEST_URL:
                manifest_url = urlparse(UPDATE_MANIFEST_URL)
                if manifest_url.scheme != "https" or not manifest_url.netloc:
                    raise ValueError("La URL del manifiesto debe usar HTTPS.")
                response = requests.get(UPDATE_MANIFEST_URL, timeout=8)
                response.raise_for_status()
                manifest = response.json()
            else:
                repository = str(
                    os.environ.get("KRAYNOR_UPDATE_REPOSITORY")
                    or RELEASE_INFO.get("repository", "")
                ).strip()
                if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repository):
                    return {
                        "ok": True,
                        "has_update": False,
                        "current_version": LAUNCHER_VERSION,
                        "latest_version": LAUNCHER_VERSION,
                        "notes": "Las actualizaciones se habilitarán cuando se publique el launcher en GitHub.",
                    }

                github_headers = {
                    "Accept": "application/vnd.github+json",
                    "User-Agent": f"KRAYNOR/{LAUNCHER_VERSION}",
                }
                if self._update_release_etag:
                    github_headers["If-None-Match"] = self._update_release_etag
                release_response = requests.get(
                    f"https://api.github.com/repos/{repository}/releases/latest",
                    headers=github_headers,
                    timeout=8,
                )
                if getattr(release_response, "status_code", None) == 304:
                    if self._update_cached_result is None:
                        raise ValueError("GitHub respondió 304, pero no hay una versión en caché.")
                    return dict(self._update_cached_result)
                release_response.raise_for_status()
                release_etag = release_response.headers.get("ETag")
                release = release_response.json()
                if not isinstance(release, dict):
                    raise ValueError("GitHub devolvió información de release no válida.")
                assets = release.get("assets")
                if not isinstance(assets, list):
                    raise ValueError("El release de GitHub no contiene una lista de archivos.")
                manifest_asset = next(
                    (
                        asset for asset in assets
                        if isinstance(asset, dict) and asset.get("name") == "version.json"
                    ),
                    None,
                )
                if not manifest_asset:
                    raise ValueError("El release de GitHub no incluye version.json.")
                manifest_url = str(manifest_asset.get("browser_download_url", "")).strip()
                manifest_parts = urlparse(manifest_url)
                if manifest_parts.scheme != "https" or not manifest_parts.netloc:
                    raise ValueError("La URL del manifiesto de GitHub no es HTTPS.")
                manifest_response = requests.get(
                    manifest_url,
                    headers=github_headers,
                    timeout=8,
                )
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

            latest_parts = self._version_parts(latest)
            current_parts = self._version_parts(LAUNCHER_VERSION)
            part_count = max(len(latest_parts), len(current_parts))
            has_update = tuple(latest_parts + (0,) * (part_count - len(latest_parts))) > tuple(
                current_parts + (0,) * (part_count - len(current_parts))
            )
            cleanup_paths = manifest.get("cleanup_paths", [])
            if cleanup_paths is None:
                cleanup_paths = []
            if not isinstance(cleanup_paths, list) or not all(
                isinstance(path, str) for path in cleanup_paths
            ):
                raise ValueError("cleanup_paths debe ser una lista de rutas.")

            result = {
                "ok": True,
                "has_update": has_update,
                "current_version": LAUNCHER_VERSION,
                "latest_version": latest,
                "notes": str(manifest.get("notes") or release_notes or "Nueva versión disponible."),
                "download_url": download_url,
                "sha256": checksum,
                "cleanup_paths": cleanup_paths,
            }
            if not UPDATE_MANIFEST_URL:
                self._update_release_etag = release_etag
                self._update_cached_result = dict(result)
            return result
        except (requests.RequestException, ValueError, TypeError, KeyError) as e:
            return {
                "ok": False,
                "has_update": False,
                "current_version": LAUNCHER_VERSION,
                "notes": f"No se pudo comprobar la actualización: {e}",
            }

    @staticmethod
    def _version_parts(version):
        parts = str(version).strip().lstrip("vV").split(".")
        if not parts or any(not part.isdecimal() for part in parts):
            raise ValueError(f"Versión no válida: {version}")
        return tuple(int(part) for part in parts)

    def _safe_update_target(self, relative_path):
        if not isinstance(relative_path, str) or not relative_path.strip():
            raise ValueError("Las rutas de actualización deben ser relativas y no vacías.")

        normalized_input = relative_path.strip().replace("\\", "/")
        drive, _ = os.path.splitdrive(relative_path)
        path_parts = normalized_input.split("/")
        if (
            drive
            or normalized_input.startswith("/")
            or any(part == ".." for part in path_parts)
        ):
            raise ValueError(f"Ruta de actualización no permitida: {relative_path}")

        normalized_path = os.path.normpath(normalized_input)
        if normalized_path in ("", ".", os.curdir, os.pardir):
            raise ValueError(f"Ruta de actualización no permitida: {relative_path}")

        root = os.path.realpath(self.base_dir)
        target = os.path.abspath(os.path.join(root, normalized_path))
        real_target = os.path.realpath(target)
        if os.path.normcase(target) != os.path.normcase(real_target):
            raise ValueError(f"La ruta de actualización atraviesa un enlace simbólico: {relative_path}")
        try:
            common_path = os.path.commonpath((root, real_target))
        except ValueError as error:
            raise ValueError(f"Ruta de actualización no permitida: {relative_path}") from error
        if (
            os.path.normcase(common_path) != os.path.normcase(root)
            or os.path.normcase(real_target) == os.path.normcase(root)
        ):
            raise ValueError(f"Ruta de actualización fuera del launcher: {relative_path}")

        top_level = normalized_path.replace("\\", "/").split("/", 1)[0].casefold()
        return real_target, top_level

    def is_minecraft_running(self):
        with self._minecraft_lock:
            self._minecraft_processes = [
                process for process in self._minecraft_processes
                if process.poll() is None
            ]
            return bool(self._minecraft_processes or self._minecraft_launches)

    def apply_launcher_update(self, download_url, cleanup_paths=None, sha256=""):
        return self.launcher_updater.apply(download_url, cleanup_paths, sha256)

    def _legacy_apply_launcher_update(self, download_url, cleanup_paths=None, sha256=""):
        with self._minecraft_lock:
            self._minecraft_processes = [
                process for process in self._minecraft_processes
                if process.poll() is None
            ]
            if self._minecraft_processes or self._minecraft_launches:
                return {"ok": False, "waiting": True, "msg": "La actualización esperará a que Minecraft se cierre."}
            if self._launcher_update_applying:
                return {"ok": False, "waiting": True, "msg": "La actualización ya está en curso."}
            self._launcher_update_applying = True

        def run_update():
            try:
                download_parts = urlparse(str(download_url or "").strip())
                if download_parts.scheme != "https" or not download_parts.netloc:
                    raise ValueError("El enlace de actualización debe usar HTTPS.")
                expected_sha256 = str(sha256 or "").strip().lower()
                if not re.fullmatch(r"[a-f0-9]{64}", expected_sha256):
                    raise ValueError("No se puede actualizar: falta un SHA-256 válido del paquete.")

                protected = {
                    "minecraft_data",
                    "music",
                    "launcher_config.json",
                    "instances.json",
                    "_update_tmp",
                }
                if cleanup_paths is None:
                    requested_cleanup_paths = []
                elif isinstance(cleanup_paths, list):
                    requested_cleanup_paths = cleanup_paths
                else:
                    raise ValueError("cleanup_paths debe ser una lista de rutas.")

                cleanup_targets = []
                for rel_path in requested_cleanup_paths:
                    target, top_level = self._safe_update_target(rel_path)
                    if top_level not in protected:
                        cleanup_targets.append(target)

                if window:
                    self._emit_update_progress("Descargando actualización del launcher...", 0)
                os.makedirs(self.updates_dir, exist_ok=True)

                if getattr(sys, "frozen", False):
                    if platform.system() != "Windows":
                        raise RuntimeError("La sustitución automática del ejecutable solo está habilitada en Windows.")

                    staged_exe = os.path.join(self.updates_dir, "KRAYNOR.new.exe")
                    digest = hashlib.sha256()
                    with requests.get(
                        str(download_url).strip(),
                        stream=True,
                        timeout=60,
                    ) as response:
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
                                if total > 0 and window:
                                    percent = min(75, 15 + int(downloaded / total * 60))
                                    self._emit_update_progress("Descargando nueva versión...", percent)
                    if digest.hexdigest().lower() != expected_sha256:
                        raise ValueError("La verificación SHA-256 del ejecutable falló.")
                    os.replace(staged_exe + ".part", staged_exe)

                    helper_path = os.path.join(self.updates_dir, "replace_launcher.ps1")
                    helper_script = r"""
param([int]$ProcessId, [string]$StagedExecutable, [string]$TargetExecutable, [string]$UpdateDirectory)
$ErrorActionPreference = 'Stop'
$backup = "$TargetExecutable.backup"
try {
    Wait-Process -Id $ProcessId -ErrorAction SilentlyContinue
    Move-Item -LiteralPath $TargetExecutable -Destination $backup -Force
    try {
        Move-Item -LiteralPath $StagedExecutable -Destination $TargetExecutable -Force
        Start-Process -FilePath $TargetExecutable -WorkingDirectory (Split-Path -Parent $TargetExecutable)
    }
    catch {
        if (Test-Path -LiteralPath $TargetExecutable) {
            Remove-Item -LiteralPath $TargetExecutable -Force
        }
        Move-Item -LiteralPath $backup -Destination $TargetExecutable -Force
        Start-Process -FilePath $TargetExecutable -WorkingDirectory (Split-Path -Parent $TargetExecutable)
        throw
    }
    Remove-Item -LiteralPath $backup -Force -ErrorAction SilentlyContinue
}
catch {
    Set-Content -LiteralPath (Join-Path $env:TEMP 'KRAYNOR-update-error.txt') -Value $_.Exception.Message
}
finally {
    Start-Sleep -Seconds 2
    Remove-Item -LiteralPath $UpdateDirectory -Recurse -Force -ErrorAction SilentlyContinue
}
"""
                    with open(helper_path, "w", encoding="utf-8") as file:
                        file.write(helper_script)
                    powershell = shutil.which("powershell.exe") or "powershell.exe"
                    creation_flags = (
                        getattr(subprocess, "DETACHED_PROCESS", 0)
                        | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
                    )
                    subprocess.Popen(
                        [
                            powershell,
                            "-NoProfile",
                            "-ExecutionPolicy",
                            "Bypass",
                            "-File",
                            helper_path,
                            "-ProcessId",
                            str(os.getpid()),
                            "-StagedExecutable",
                            staged_exe,
                            "-TargetExecutable",
                            sys.executable,
                            "-UpdateDirectory",
                            self.updates_dir,
                        ],
                        cwd=self.base_dir,
                        stdin=subprocess.DEVNULL,
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                        creationflags=creation_flags,
                    )
                    if window:
                        self._emit_update_progress("Actualización lista. Reiniciando el launcher...", 100)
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
                                if total > 0 and window:
                                    percent = min(75, 15 + int(downloaded / total * 60))
                                    self._emit_update_progress("Descargando paquete...", percent)
                if digest.hexdigest().lower() != expected_sha256:
                    raise ValueError("La verificación SHA-256 del paquete de actualización falló.")
                os.replace(temp_zip_path, zip_path)

                if window:
                    self._emit_update_progress("Validando paquete de actualización...", 78)

                with zipfile.ZipFile(zip_path, "r") as archive:
                    bad_member = archive.testzip()
                    if bad_member:
                        raise ValueError(f"El ZIP está dañado: {bad_member}")

                    archive_members = []
                    for member in archive.infolist():
                        member_name = member.filename.rstrip("/\\")
                        if not member_name or member_name in (".", ".."):
                            continue
                        destination, top_level = self._safe_update_target(member_name)
                        if top_level in protected:
                            continue
                        mode = member.external_attr >> 16
                        if stat.S_ISLNK(mode):
                            raise ValueError(f"El ZIP contiene un enlace no permitido: {member.filename}")
                        archive_members.append((member, destination))

                    if window:
                        self._emit_update_progress("Borrando archivos de versión anterior...", 82)
                    for target in cleanup_targets:
                        if os.path.islink(target) or os.path.isfile(target):
                            os.remove(target)
                        elif os.path.isdir(target):
                            shutil.rmtree(target)

                    if window:
                        self._emit_update_progress("Extrayendo nueva versión...", 90)
                    for member, destination in archive_members:
                        if member.is_dir():
                            os.makedirs(destination, exist_ok=True)
                        else:
                            os.makedirs(os.path.dirname(destination), exist_ok=True)
                            with archive.open(member) as source, open(destination, "wb") as target:
                                shutil.copyfileobj(source, target)

                shutil.rmtree(self.updates_dir)
                if window:
                    self._emit_update_progress("¡Actualización aplicada! Reiniciando...", 100)
                subprocess.Popen([sys.executable, os.path.join(self.base_dir, "main.py")], cwd=self.base_dir)
                os._exit(0)
            except (OSError, requests.RequestException, zipfile.BadZipFile, ValueError, RuntimeError) as error:
                with self._minecraft_lock:
                    self._launcher_update_applying = False
                cleanup_error = ""
                if os.path.isdir(self.updates_dir):
                    try:
                        shutil.rmtree(self.updates_dir)
                    except OSError as cleanup_exception:
                        cleanup_error = f" No se pudo limpiar la carpeta temporal: {cleanup_exception}"
                err = json.dumps(f"Error al actualizar: {error}.{cleanup_error}")
                if window:
                    window.evaluate_js(f"failLauncherUpdate({err})")

        threading.Thread(target=run_update, daemon=True).start()
        return "Descargando y aplicando nueva versión..."

    def _emit_progress(self, status_text, current, total):
        if window:
            percent = min(100, max(0, int((current / total) * 100))) if total > 0 else 0
            safe_text = json.dumps(status_text)
            window.evaluate_js(f"updateDownloadBar({safe_text}, {percent})")

    def _emit_update_progress(self, status_text, percent):
        if window:
            safe_text = json.dumps(status_text)
            safe_percent = min(100, max(0, int(percent)))
            window.evaluate_js(f"updateLauncherProgress({safe_text}, {safe_percent})")

    def _report_launcher_update_failure(self, message):
        if window:
            safe_message = json.dumps(str(message))
            window.evaluate_js(f"failLauncherUpdate({safe_message})")

    def search_modrinth(self, query="", project_type="mod"):
        url = "https://api.modrinth.com/v2/search"
        facets = f'[["project_type:{project_type}"]]'
        params = {"query": query, "limit": 8, "facets": facets}
        headers = {"User-Agent": "KRAYNOR/2.1"}
        try:
            res = requests.get(url, params=params, headers=headers, timeout=10)
            if res.status_code == 200:
                return res.json().get("hits", [])
        except Exception:
            pass
        return []

    def install_mod(self, project_id, title, minecraft_version="", loader=""):
        project_id = str(project_id or "").strip()
        title = str(title or "Mod").strip()[:100]
        minecraft_version = str(minecraft_version or "").strip()
        loader = str(loader or "").strip().lower()
        if not re.fullmatch(r"[A-Za-z0-9]{1,64}", project_id):
            return "El identificador del mod no es válido."
        if loader not in {"fabric", "forge", "neoforge", "quilt"}:
            return "Selecciona Fabric, Forge, NeoForge o Quilt antes de instalar mods."
        if not re.fullmatch(r"\d+(?:\.\d+){1,3}", minecraft_version):
            return "Selecciona una versión válida de Minecraft."
        url = f"https://api.modrinth.com/v2/project/{project_id}/version"
        headers = {"User-Agent": "KRAYNOR/2.1"}
        try:
            res = requests.get(
                url,
                headers=headers,
                params={
                    "game_versions": json.dumps([minecraft_version]),
                    "loaders": json.dumps([loader]),
                },
                timeout=10,
            )
            res.raise_for_status()
            versions = res.json()
            if not isinstance(versions, list):
                return "Modrinth devolvió una lista de versiones no válida."
            for ver in versions:
                files = ver.get("files") if isinstance(ver, dict) else None
                if not isinstance(files, list):
                    continue
                chosen_file = next(
                    (item for item in files if isinstance(item, dict) and item.get("primary")),
                    files[0] if files else None,
                )
                if not isinstance(chosen_file, dict):
                    continue
                filename = str(chosen_file.get("filename") or "")
                download_url = str(chosen_file.get("url") or "")
                parsed_url = urlparse(download_url)
                if (
                    not filename.lower().endswith(".jar")
                    or os.path.basename(filename) != filename
                    or parsed_url.scheme != "https"
                    or parsed_url.hostname != "cdn.modrinth.com"
                ):
                    continue
                file_response = requests.get(download_url, headers=headers, timeout=30)
                file_response.raise_for_status()
                mods_dir = os.path.realpath(os.path.join(self.mc_dir, "mods"))
                os.makedirs(mods_dir, exist_ok=True)
                dest_path = os.path.realpath(os.path.join(mods_dir, filename))
                if os.path.commonpath((mods_dir, dest_path)) != mods_dir:
                    return "El nombre del archivo descargado no es válido."
                with open(dest_path, "wb") as file:
                    file.write(file_response.content)
                return f"¡{title} compatible con Minecraft {minecraft_version} y {loader} instalado!"
        except Exception as e:
            return f"Error al descargar: {e}"
        return f"No hay una versión compatible de {title} para Minecraft {minecraft_version} y {loader}."

    def import_local_mod(self):
        if not window:
            return {"ok": False, "msg": "La ventana del launcher no está lista."}

        selected_files = window.create_file_dialog(
            webview.OPEN_DIALOG,
            file_types=("Archivos de mod de Minecraft (*.jar)",),
        )
        if not selected_files:
            return {"ok": False, "msg": "No se seleccionó ningún archivo."}

        source_path = selected_files[0]
        if not os.path.isfile(source_path) or not source_path.lower().endswith(".jar"):
            return {"ok": False, "msg": "Selecciona un archivo .jar válido."}
        if not zipfile.is_zipfile(source_path):
            return {"ok": False, "msg": "El archivo seleccionado no es un mod JAR válido."}

        mods_dir = os.path.realpath(os.path.join(self.mc_dir, "mods"))
        os.makedirs(mods_dir, exist_ok=True)
        filename = os.path.basename(source_path)
        destination_path = os.path.realpath(os.path.join(mods_dir, filename))
        if os.path.commonpath((mods_dir, destination_path)) != mods_dir:
            return {"ok": False, "msg": "El nombre del archivo seleccionado no es válido."}
        if os.path.exists(destination_path) or os.path.exists(destination_path + ".disabled"):
            return {"ok": False, "msg": f"Ya existe un mod llamado {filename} en la biblioteca."}

        try:
            shutil.copyfile(source_path, destination_path)
        except OSError as error:
            return {"ok": False, "msg": f"No se pudo importar {filename}: {error}"}
        return {"ok": True, "msg": f"{filename} se agregó a la biblioteca local."}

    def get_library_mods(self):
        mods_dir = os.path.join(self.mc_dir, "mods")
        files = []
        for fname in sorted(os.listdir(mods_dir)):
            fpath = os.path.join(mods_dir, fname)
            if os.path.isfile(fpath) and fname.lower().endswith((".jar", ".jar.disabled")):
                files.append({
                    "filename": fname,
                    "enabled": fname.lower().endswith(".jar"),
                    "size_kb": round(os.path.getsize(fpath) / 1024, 1),
                })
        return files

    def toggle_mod(self, filename):
        mods_dir = os.path.join(self.mc_dir, "mods")
        clean_filename = os.path.basename(str(filename or ""))
        clean_filename_lower = clean_filename.lower()
        if clean_filename != filename or not clean_filename_lower.endswith((".jar", ".jar.disabled")):
            return False
        mods_dir = os.path.realpath(mods_dir)
        old_path = os.path.realpath(os.path.join(mods_dir, clean_filename))
        if os.path.commonpath((mods_dir, old_path)) != mods_dir:
            return False
        if not os.path.exists(old_path):
            return False
        new_path = (
            os.path.join(mods_dir, clean_filename + ".disabled")
            if clean_filename_lower.endswith(".jar")
            else os.path.join(mods_dir, clean_filename[:-9])
        )
        if os.path.exists(new_path):
            return False
        os.rename(old_path, new_path)
        return True

    def get_instances(self):
        with open(self.instances_file, "r", encoding="utf-8") as f:
            return json.load(f)

    def create_instance(self, name, version, ram, loader="vanilla"):
        loader = str(loader or "vanilla").strip().lower()
        if loader not in {"vanilla", "fabric", "forge", "neoforge", "quilt"}:
            raise ValueError("El cargador de la instancia no es válido.")
        clean_version = str(version or "").strip()
        if not re.fullmatch(r"[A-Za-z0-9._-]{1,40}", clean_version):
            raise ValueError("La versión de la instancia no es válida.")
        clean_name = str(name or f"Perfil {clean_version}").strip()[:40]
        if not clean_name:
            clean_name = f"Perfil {clean_version}"
        if isinstance(ram, bool) or isinstance(ram, float) and not ram.is_integer():
            raise ValueError("La memoria de la instancia debe ser un número entero.")
        try:
            ram_value = int(ram)
        except (TypeError, ValueError):
            raise ValueError("La memoria de la instancia debe ser un número entero.")
        if not 1 <= ram_value <= 64:
            raise ValueError("La memoria de la instancia debe estar entre 1 y 64 GB.")
        instances = self.get_instances()
        instances.append({
            "id": str(uuid.uuid4())[:8],
            "name": clean_name,
            "version": clean_version,
            "ram": ram_value,
            "loader": loader,
        })
        with open(self.instances_file, "w", encoding="utf-8") as f:
            json.dump(instances, f, indent=2)
        return instances

    def _skin_filename(self, username):
        safe_user = "".join(
            char for char in (username or "Player")
            if char.isalnum() or char in ("_", "-")
        ).strip() or "Player"
        return f"{safe_user}.png"

    def get_saved_skin(self):
        config = self.get_config()
        filename = config.get("skin_path")
        if not isinstance(filename, str) or not filename:
            return {"ok": False, "msg": "No hay una skin local guardada."}
        if os.path.basename(filename) != filename:
            return {"ok": False, "msg": "La ruta de la skin guardada no es válida."}

        skin_path = os.path.realpath(os.path.join(self.skins_dir, filename))
        if os.path.commonpath((os.path.realpath(self.skins_dir), skin_path)) != os.path.realpath(self.skins_dir):
            return {"ok": False, "msg": "La ruta de la skin guardada no es válida."}
        if not os.path.isfile(skin_path):
            return {"ok": False, "msg": "No se encontró el archivo de la skin guardada."}

        with open(skin_path, "rb") as file:
            data = base64.b64encode(file.read()).decode("ascii")
        preview_username = config.get("skin_preview_username")
        preview_url = (
            f"https://mc-heads.net/body/{quote(preview_username, safe='')}/150"
            if isinstance(preview_username, str) and preview_username.strip()
            else ""
        )
        return {
            "ok": True,
            "data_url": f"data:image/png;base64,{data}",
            "preview_url": preview_url,
        }

    def select_skin_file(self, username):
        if not window:
            return {"ok": False, "msg": "Ventana no lista"}
        result = window.create_file_dialog(webview.OPEN_DIALOG, file_types=("Archivos de Skin (*.png)",))
        if not result:
            return {"ok": False, "msg": "Selección cancelada"}

        src_path = result[0]
        if not os.path.isfile(src_path) or not src_path.lower().endswith(".png"):
            return {"ok": False, "msg": "Selecciona un archivo PNG válido."}
        with open(src_path, "rb") as file:
            if file.read(8) != b"\x89PNG\r\n\x1a\n":
                return {"ok": False, "msg": "El archivo seleccionado no es una imagen PNG válida."}

        filename = self._skin_filename(username)
        dest_path = os.path.join(self.skins_dir, filename)
        shutil.copyfile(src_path, dest_path)
        self.save_config({"skin_path": filename, "skin_preview_username": None})

        with open(dest_path, "rb") as f:
            b64 = base64.b64encode(f.read()).decode("utf-8")
        return {
            "ok": True,
            "msg": f"Skin guardada para {os.path.splitext(filename)[0]}",
            "data_url": f"data:image/png;base64,{b64}",
        }

    def save_skin_from_nick(self, target_nick, current_user):
        target = (target_nick or "").strip()
        if not target:
            return {"ok": False, "msg": "Escribe un nickname válido"}
        try:
            url = f"https://minotar.net/skin/{quote(target, safe='')}"
            res = requests.get(url, timeout=10)
            if res.status_code != 200:
                return {"ok": False, "msg": "No se encontró skin para ese usuario"}
            if not res.content.startswith(b"\x89PNG\r\n\x1a\n"):
                return {"ok": False, "msg": "El servicio devolvió una imagen PNG inválida."}

            filename = self._skin_filename(current_user)
            dest_path = os.path.join(self.skins_dir, filename)
            with open(dest_path, "wb") as f:
                f.write(res.content)
            self.save_config({
                "skin_path": filename,
                "skin_preview_username": target,
            })
            b64 = base64.b64encode(res.content).decode("utf-8")
            return {
                "ok": True,
                "msg": f"Skin de {target} guardada localmente",
                "data_url": f"data:image/png;base64,{b64}",
                "preview_url": f"https://mc-heads.net/body/{quote(target, safe='')}/140",
            }
        except (requests.RequestException, OSError) as e:
            return {"ok": False, "msg": f"Error al obtener skin: {e}"}

    def get_music_list(self):
        music_dir = os.path.join(self.base_dir, "music")
        tracks = []
        for f in sorted(os.listdir(music_dir)):
            if f.lower().endswith((".mp3", ".wav", ".ogg")):
                full_path = os.path.abspath(os.path.join(music_dir, f))
                tracks.append({
                    "title": os.path.splitext(f)[0],
                    "type": "Archivo Local",
                    "url": "file:///" + full_path.replace("\\", "/"),
                })
        return tracks

    def _server_json(self, url, headers=None):
        parsed_url = urlparse(url)
        if parsed_url.scheme != "https" or not parsed_url.netloc:
            raise ValueError("La fuente del servidor no usa una URL HTTPS válida.")
        response = requests.get(url, headers=headers, timeout=(10, 30))
        response.raise_for_status()
        return response.json()

    def _download_server_artifact(self, url, destination, checksum=None, checksum_type="sha1"):
        parsed_url = urlparse(url)
        if parsed_url.scheme != "https" or not parsed_url.netloc:
            raise ValueError("La descarga del servidor no usa una URL HTTPS válida.")

        temp_path = destination + ".part"
        digest = hashlib.new(checksum_type) if checksum else None
        try:
            with requests.get(url, stream=True, timeout=(15, 60)) as response:
                response.raise_for_status()
                if urlparse(response.url).scheme != "https":
                    raise ValueError("La descarga redirigió a una conexión no segura.")

                content_length = response.headers.get("Content-Length")
                if content_length and int(content_length) > 1_500_000_000:
                    raise ValueError("El archivo del servidor supera el límite de tamaño permitido.")

                downloaded = 0
                with open(temp_path, "wb") as file:
                    for chunk in response.iter_content(chunk_size=1024 * 1024):
                        if not chunk:
                            continue
                        downloaded += len(chunk)
                        if downloaded > 1_500_000_000:
                            raise ValueError("El archivo del servidor supera el límite de tamaño permitido.")
                        file.write(chunk)
                        if digest:
                            digest.update(chunk)

            if checksum and digest.hexdigest().lower() != checksum.lower():
                raise ValueError("La verificación de integridad del archivo descargado falló.")
            if not zipfile.is_zipfile(temp_path):
                raise ValueError("El archivo descargado no es un JAR válido.")
            os.replace(temp_path, destination)
            return destination
        except Exception:
            if os.path.exists(temp_path):
                os.remove(temp_path)
            raise

    @staticmethod
    def _version_sort_key(version):
        return tuple(int(part) for part in re.findall(r"\d+", version))

    @staticmethod
    def _local_server_ip():
        probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            probe.connect(("8.8.8.8", 80))
            return probe.getsockname()[0]
        except OSError:
            return "127.0.0.1"
        finally:
            probe.close()

    def get_local_server_ip(self):
        local_ip = self._local_server_ip()
        if ipaddress.ip_address(local_ip).is_loopback:
            return {
                "ok": False,
                "ip": local_ip,
                "msg": "No se detectó una conexión de red local activa.",
            }
        return {"ok": True, "ip": local_ip}

    def get_public_server_ip(self):
        try:
            response = requests.get(
                "https://api.ipify.org",
                params={"format": "json"},
                timeout=(5, 10),
            )
            response.raise_for_status()
            if urlparse(response.url).scheme != "https":
                raise ValueError("La consulta redirigió a una conexión no segura.")
            payload = response.json()
            if not isinstance(payload, dict) or not isinstance(payload.get("ip"), str):
                raise ValueError("El servicio devolvió una respuesta no válida.")
            public_ip = ipaddress.ip_address(payload["ip"].strip()).compressed
            return {"ok": True, "ip": public_ip}
        except (requests.RequestException, ValueError, TypeError) as error:
            return {
                "ok": False,
                "msg": f"No se pudo consultar la IP pública: {error}",
            }

    def update_duckdns(self, domain, token):
        clean_domain = (domain or "").strip().lower()
        if clean_domain.endswith(".duckdns.org"):
            clean_domain = clean_domain[:-len(".duckdns.org")]
        clean_token = (token or "").strip()
        if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", clean_domain):
            return {"ok": False, "msg": "Escribe un subdominio DuckDNS válido, sin .duckdns.org."}
        if not clean_token:
            return {"ok": False, "msg": "Escribe el token de DuckDNS para actualizar el dominio."}

        try:
            response = requests.get(
                "https://www.duckdns.org/update",
                params={"domains": clean_domain, "token": clean_token, "ip": ""},
                timeout=(8, 15),
            )
            response.raise_for_status()
        except requests.RequestException:
            return {"ok": False, "msg": "DuckDNS no respondió. Comprueba tu conexión e inténtalo de nuevo."}

        if response.text.strip().upper() != "OK":
            return {"ok": False, "msg": "DuckDNS rechazó la actualización. Revisa el subdominio y el token."}
        return {
            "ok": True,
            "domain": f"{clean_domain}.duckdns.org",
            "msg": f"Dominio {clean_domain}.duckdns.org actualizado con tu IP pública.",
        }

    def _install_server_distribution(self, server_type, mc_version, srv_dir):
        jar_path = os.path.join(srv_dir, "server.jar")
        java = shutil.which("java")
        user_agent = {"User-Agent": f"KRAYNOR/{LAUNCHER_VERSION} (https://papermc.io)"}

        if server_type == "vanilla":
            manifest = self._server_json("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
            if not isinstance(manifest, dict) or not isinstance(manifest.get("versions"), list):
                raise ValueError("Mojang devolvió un manifiesto de versiones no válido.")
            version_entry = next(
                (
                    item for item in manifest["versions"]
                    if isinstance(item, dict) and item.get("id") == mc_version
                ),
                None,
            )
            if not version_entry:
                raise ValueError(f"Mojang no ofrece la versión {mc_version} en el manifiesto oficial.")
            metadata = self._server_json(version_entry.get("url", ""))
            if not isinstance(metadata, dict):
                raise ValueError(f"Mojang devolvió metadatos no válidos para Minecraft {mc_version}.")
            downloads = metadata.get("downloads")
            download = downloads.get("server") if isinstance(downloads, dict) else None
            if not isinstance(download, dict) or not download.get("url"):
                raise ValueError(f"La versión {mc_version} no tiene un servidor Vanilla descargable.")
            return self._download_server_artifact(
                download["url"],
                jar_path,
                download.get("sha1"),
                "sha1",
            )

        if server_type == "paper":
            builds = self._server_json(
                f"https://fill.papermc.io/v3/projects/paper/versions/{quote(mc_version, safe='')}/builds",
                headers=user_agent,
            )
            if not isinstance(builds, list):
                message = builds.get("message") if isinstance(builds, dict) else None
                raise ValueError(message or f"Paper devolvió una respuesta no válida para Minecraft {mc_version}.")
            stable_builds = []
            for build in builds:
                if not isinstance(build, dict) or build.get("channel") != "STABLE":
                    continue
                build_downloads = build.get("downloads")
                server_download = (
                    build_downloads.get("server:default")
                    if isinstance(build_downloads, dict)
                    else None
                )
                if isinstance(server_download, dict) and server_download.get("url"):
                    stable_builds.append(build)
            if not stable_builds:
                raise ValueError(f"Paper no tiene una compilación estable para Minecraft {mc_version}.")
            download = max(stable_builds, key=lambda build: int(build.get("id", 0)))
            server_download = download["downloads"]["server:default"]
            checksums = server_download.get("checksums")
            checksum = checksums.get("sha256") if isinstance(checksums, dict) else None
            return self._download_server_artifact(
                server_download["url"],
                jar_path,
                checksum,
                "sha256",
            )

        if server_type == "purpur":
            metadata = self._server_json(
                f"https://api.purpurmc.org/v2/purpur/{quote(mc_version, safe='')}"
            )
            if not isinstance(metadata, dict):
                raise ValueError(f"Purpur devolvió una respuesta no válida para Minecraft {mc_version}.")
            builds = metadata.get("builds")
            latest_build = builds.get("latest") if isinstance(builds, dict) else None
            if latest_build is None:
                raise ValueError(f"Purpur no tiene una compilación para Minecraft {mc_version}.")
            download_url = (
                f"https://api.purpurmc.org/v2/purpur/{quote(mc_version, safe='')}/"
                f"{quote(str(latest_build), safe='')}/download"
            )
            return self._download_server_artifact(download_url, jar_path)

        if server_type == "fabric":
            loader_versions = self._server_json(
                f"https://meta.fabricmc.net/v2/versions/loader/{quote(mc_version, safe='')}"
            )
            installer_versions = self._server_json("https://meta.fabricmc.net/v2/versions/installer")
            if not isinstance(loader_versions, list) or not isinstance(installer_versions, list):
                raise ValueError(f"Fabric devolvió metadatos no válidos para Minecraft {mc_version}.")
            stable_loaders = [
                item.get("loader", {}).get("version")
                for item in loader_versions
                if isinstance(item, dict)
                and isinstance(item.get("loader"), dict)
                and item["loader"].get("stable")
                and item["loader"].get("version")
            ]
            stable_installers = [
                item.get("version")
                for item in installer_versions
                if isinstance(item, dict)
                and item.get("stable")
                and item.get("version")
            ]
            if not stable_loaders or not stable_installers:
                raise ValueError(f"Fabric no tiene un instalador estable para Minecraft {mc_version}.")
            download_url = (
                "https://meta.fabricmc.net/v2/versions/loader/"
                f"{quote(mc_version, safe='')}/{quote(stable_loaders[0], safe='')}/"
                f"{quote(stable_installers[0], safe='')}/server/jar"
            )
            return self._download_server_artifact(download_url, jar_path)

        if server_type in ("forge", "neoforge"):
            if not java:
                raise RuntimeError("No se encontró Java en PATH; instálalo antes de crear este tipo de servidor.")

            if server_type == "forge":
                metadata_url = "https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml"
                response = requests.get(metadata_url, timeout=(10, 30))
                response.raise_for_status()
                root = ET.fromstring(response.content)
                versions = [
                    item.text for item in root.findall(".//version")
                    if item.text and item.text.startswith(f"{mc_version}-")
                ]
                if not versions:
                    raise ValueError(f"Forge no ofrece una versión compatible con Minecraft {mc_version}.")
                selected = max(versions, key=self._version_sort_key)
                installer_url = (
                    "https://maven.minecraftforge.net/net/minecraftforge/forge/"
                    f"{quote(selected, safe='')}/forge-{quote(selected, safe='')}-installer.jar"
                )
                installer_name = "forge-installer.jar"
            else:
                metadata_url = "https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml"
                response = requests.get(metadata_url, timeout=(10, 30))
                response.raise_for_status()
                root = ET.fromstring(response.content)
                version_parts = mc_version.split(".")
                prefix = ".".join(version_parts[1:]) if version_parts[0] == "1" else ".".join(version_parts[:2])
                versions = [
                    item.text for item in root.findall(".//version")
                    if item.text
                    and item.text.startswith(f"{prefix}.")
                    and re.fullmatch(r"\d+(?:\.\d+)*", item.text)
                ]
                if not versions:
                    raise ValueError(f"NeoForge no ofrece una versión compatible con Minecraft {mc_version}.")
                selected = max(versions, key=self._version_sort_key)
                installer_url = (
                    "https://maven.neoforged.net/releases/net/neoforged/neoforge/"
                    f"{quote(selected, safe='')}/neoforge-{quote(selected, safe='')}-installer.jar"
                )
                installer_name = "neoforge-installer.jar"

            installer_path = self._download_server_artifact(
                installer_url,
                os.path.join(srv_dir, installer_name),
            )
            try:
                result = subprocess.run(
                    [java, "-jar", installer_path, "--installServer"],
                    cwd=srv_dir,
                    capture_output=True,
                    text=True,
                    errors="replace",
                    timeout=1800,
                    check=False,
                )
            except subprocess.TimeoutExpired as error:
                raise RuntimeError("El instalador agotó el límite de 30 minutos.") from error
            finally:
                if os.path.exists(installer_path):
                    os.remove(installer_path)

            if result.returncode != 0:
                details = (result.stdout or "")[-1200:].strip()
                raise RuntimeError(
                    f"El instalador de {server_type.title()} terminó con error."
                    + (f" Detalle: {details}" if details else "")
                )
            run_script = "run.bat" if os.name == "nt" else "run.sh"
            if not os.path.isfile(os.path.join(srv_dir, run_script)):
                raise RuntimeError(
                    f"El instalador terminó, pero no creó el archivo {run_script} esperado."
                )
            return None

        if server_type == "spigot":
            if not java:
                raise RuntimeError("No se encontró Java en PATH; instálalo antes de compilar Spigot.")
            build_tools_url = (
                "https://hub.spigotmc.org/jenkins/job/BuildTools/lastSuccessfulBuild/"
                "artifact/target/BuildTools.jar"
            )
            build_tools_path = self._download_server_artifact(
                build_tools_url,
                os.path.join(srv_dir, "BuildTools.jar"),
            )
            try:
                result = subprocess.run(
                    [java, "-jar", build_tools_path, "--rev", mc_version],
                    cwd=srv_dir,
                    capture_output=True,
                    text=True,
                    errors="replace",
                    timeout=1800,
                    check=False,
                )
            except subprocess.TimeoutExpired as error:
                raise RuntimeError("La compilación de Spigot agotó el límite de 30 minutos.") from error
            finally:
                if os.path.exists(build_tools_path):
                    os.remove(build_tools_path)

            if result.returncode != 0:
                details = (result.stdout or "")[-1200:].strip()
                raise RuntimeError(
                    "BuildTools no pudo compilar Spigot para esta versión."
                    + (f" Detalle: {details}" if details else "")
                )
            built_jar = os.path.join(srv_dir, f"spigot-{mc_version}.jar")
            if not os.path.isfile(built_jar):
                raise RuntimeError("BuildTools terminó, pero no generó el JAR de Spigot esperado.")
            shutil.copy2(built_jar, jar_path)
            return jar_path

        raise ValueError("La distribución seleccionada no está soportada.")

    def create_local_server(
        self,
        server_name,
        mc_version,
        ram_gb,
        server_type="vanilla",
        jar_url="",
        online_mode=False,
        server_port=25565,
        access_mode="lan",
        public_address="",
        duckdns_domain="",
        duckdns_token="",
        game_mode="survival",
        difficulty="normal",
        max_players=20,
        pvp=True,
        allow_flight=False,
        allow_nether=True,
        view_distance=10,
        simulation_distance=10,
        spawn_protection=16,
        motd="",
        hardcore=False,
        generate_structures=True,
        enable_command_block=False,
        level_seed="",
    ):
        if jar_url and jar_url.strip():
            return {
                "ok": False,
                "msg": "La descarga manual de JAR ya no está disponible. Elige una distribución compatible.",
            }

        clean_name = "".join(
            char for char in (server_name or "")
            if char.isalnum() or char in (" ", "_", "-")
        ).strip()[:64] or "ServidorLocal"
        clean_version = (mc_version or "").strip()
        clean_type = (server_type or "vanilla").strip().lower()
        supported_types = {"vanilla", "paper", "purpur", "fabric", "forge", "neoforge", "spigot"}
        if clean_type not in supported_types:
            return {"ok": False, "msg": "La distribución seleccionada no está soportada."}
        if not re.fullmatch(r"[A-Za-z0-9._-]{1,40}", clean_version):
            return {"ok": False, "msg": "La versión de Minecraft no es válida."}

        if any(
            isinstance(value, bool) or isinstance(value, float) and not value.is_integer()
            for value in (ram_gb, server_port)
        ):
            return {"ok": False, "msg": "La RAM y el puerto deben ser números enteros."}
        try:
            ram_val = int(ram_gb if ram_gb is not None and str(ram_gb).strip() else 2)
            port_val = int(server_port if server_port is not None and str(server_port).strip() else 25565)
        except (TypeError, ValueError):
            return {"ok": False, "msg": "La RAM y el puerto deben ser números válidos."}
        if not 1 <= ram_val <= 64:
            return {"ok": False, "msg": "La memoria RAM debe estar entre 1 y 64 GB."}
        if not 1 <= port_val <= 65535:
            return {"ok": False, "msg": "El puerto debe estar entre 1 y 65535."}

        clean_game_mode = str(game_mode or "survival").strip().lower()
        if clean_game_mode not in {"survival", "creative", "adventure", "spectator"}:
            return {"ok": False, "msg": "El modo de juego seleccionado no es válido."}
        clean_difficulty = str(difficulty or "normal").strip().lower()
        if clean_difficulty not in {"peaceful", "easy", "normal", "hard"}:
            return {"ok": False, "msg": "La dificultad seleccionada no es válida."}
        advanced_values = (max_players, view_distance, simulation_distance, spawn_protection)
        if any(
            isinstance(value, bool) or isinstance(value, float) and not value.is_integer()
            for value in advanced_values
        ):
            return {"ok": False, "msg": "Las opciones avanzadas del servidor deben ser números enteros."}
        try:
            max_players_val = int(max_players)
            view_distance_val = int(view_distance)
            simulation_distance_val = int(simulation_distance)
            spawn_protection_val = int(spawn_protection)
        except (TypeError, ValueError):
            return {"ok": False, "msg": "Las opciones avanzadas del servidor deben ser números enteros."}
        if not 1 <= max_players_val <= 1000:
            return {"ok": False, "msg": "El límite de jugadores debe estar entre 1 y 1000."}
        if not 2 <= view_distance_val <= 32 or not 2 <= simulation_distance_val <= 32:
            return {"ok": False, "msg": "La distancia de visión y simulación debe estar entre 2 y 32 chunks."}
        if not 0 <= spawn_protection_val <= 1000:
            return {"ok": False, "msg": "La protección de aparición debe estar entre 0 y 1000 bloques."}

        access_mode = (access_mode or "lan").strip().lower()
        if access_mode not in {"lan", "manual", "duckdns"}:
            return {"ok": False, "msg": "El modo de conexión seleccionado no es válido."}

        boolean_values = []
        for value in (
            online_mode,
            pvp,
            allow_flight,
            allow_nether,
            hardcore,
            generate_structures,
            enable_command_block,
        ):
            if isinstance(value, bool):
                boolean_values.append(value)
            elif str(value).strip().lower() in {"true", "1", "yes", "sí", "si"}:
                boolean_values.append(True)
            elif str(value).strip().lower() in {"false", "0", "no"}:
                boolean_values.append(False)
            else:
                return {"ok": False, "msg": "Una opción de sí/no del servidor no es válida."}
        (
            online_mode,
            pvp,
            allow_flight,
            allow_nether,
            hardcore,
            generate_structures,
            enable_command_block,
        ) = boolean_values
        clean_level_seed = str(level_seed or "").strip()
        if len(clean_level_seed) > 64 or re.search(r"[\r\n\x00]", clean_level_seed):
            return {"ok": False, "msg": "La semilla debe tener 64 caracteres o menos y no incluir saltos de línea."}
        clean_motd = re.sub(r"[\r\n]+", " ", str(motd or "")).strip()[:59]
        if not clean_motd:
            clean_motd = f"{clean_name} - {clean_type} - Creado en KRAYNOR"
        server_game_mode = clean_game_mode
        server_difficulty = clean_difficulty
        version_match = re.match(r"^(\d+)\.(\d+)", clean_version)
        if version_match and (int(version_match.group(1)), int(version_match.group(2))) < (1, 13):
            server_game_mode = {
                "survival": "0",
                "creative": "1",
                "adventure": "2",
                "spectator": "3",
            }[clean_game_mode]
            server_difficulty = {
                "peaceful": "0",
                "easy": "1",
                "normal": "2",
                "hard": "3",
            }[clean_difficulty]

        local_ip = self._local_server_ip()
        if access_mode == "manual":
            address = (public_address or "").strip()
            if not address or any(char in address for char in "/\\ \r\n\t"):
                return {"ok": False, "msg": "Escribe una IP pública o un dominio válido."}
            try:
                parsed_address = ipaddress.ip_address(address)
                address = parsed_address.compressed
                connect_address = f"[{address}]:{port_val}" if parsed_address.version == 6 else f"{address}:{port_val}"
            except ValueError:
                if len(address) > 253 or not re.fullmatch(
                    r"(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?",
                    address,
                ):
                    return {"ok": False, "msg": "Escribe una IP pública o un dominio válido."}
                connect_address = f"{address}:{port_val}"
        elif access_mode == "duckdns":
            dns_result = self.update_duckdns(duckdns_domain, duckdns_token)
            if not dns_result.get("ok"):
                return dns_result
            connect_address = f"{dns_result['domain']}:{port_val}"
        else:
            connect_address = f"{local_ip}:{port_val}"

        servers_dir = os.path.join(self.base_dir, "local_servers")
        srv_dir = os.path.join(servers_dir, clean_name)
        os.makedirs(srv_dir, exist_ok=True)

        try:
            self._install_server_distribution(clean_type, clean_version, srv_dir)
            with open(os.path.join(srv_dir, "eula.txt"), "w", encoding="utf-8") as file:
                file.write("eula=true\n")

            props_path = os.path.join(srv_dir, "server.properties")
            required_properties = {
                "motd": clean_motd,
                "server-ip": "",
                "server-port": str(port_val),
                "online-mode": "true" if online_mode else "false",
                "gamemode": server_game_mode,
                "difficulty": server_difficulty,
                "max-players": str(max_players_val),
                "pvp": str(pvp).lower(),
                "allow-flight": str(allow_flight).lower(),
                "allow-nether": str(allow_nether).lower(),
                "view-distance": str(view_distance_val),
                "simulation-distance": str(simulation_distance_val),
                "spawn-protection": str(spawn_protection_val),
                "hardcore": str(hardcore).lower(),
                "generate-structures": str(generate_structures).lower(),
                "enable-command-block": str(enable_command_block).lower(),
                "level-seed": clean_level_seed,
            }
            property_lines = []
            existing_keys = set()
            if os.path.isfile(props_path):
                with open(props_path, "r", encoding="utf-8") as file:
                    for line in file:
                        if "=" not in line or line.lstrip().startswith("#"):
                            property_lines.append(line)
                            continue
                        key = line.rstrip("\r\n").split("=", 1)[0]
                        existing_keys.add(key)
                        if key in required_properties:
                            property_lines.append(f"{key}={required_properties[key]}\n")
                        else:
                            property_lines.append(line)

            if property_lines and not property_lines[-1].endswith(("\n", "\r")):
                property_lines[-1] += "\n"
            for key, value in required_properties.items():
                if key not in existing_keys:
                    property_lines.append(f"{key}={value}\n")
            with open(props_path, "w", encoding="utf-8") as file:
                file.writelines(property_lines)

            if clean_type in {"forge", "neoforge"}:
                with open(os.path.join(srv_dir, "user_jvm_args.txt"), "w", encoding="utf-8") as file:
                    file.write(f"-Xms1G\n-Xmx{ram_val}G\n")

            with open(os.path.join(srv_dir, "start.bat"), "w", encoding="utf-8") as file:
                file.write("@echo off\n")
                file.write(f"title {clean_name}\n")
                file.write('cd /d "%~dp0"\n')
                if clean_type in {"forge", "neoforge"}:
                    file.write('call "run.bat" nogui\n')
                else:
                    file.write(f"java -Xmx{ram_val}G -Xms1G -jar server.jar nogui\n")
                file.write("pause\n")

            with open(os.path.join(srv_dir, "start.sh"), "w", encoding="utf-8") as file:
                file.write("#!/bin/sh\n")
                file.write('cd "$(dirname "$0")"\n')
                if clean_type in {"forge", "neoforge"}:
                    file.write('exec sh ./run.sh nogui\n')
                else:
                    file.write(f"exec java -Xmx{ram_val}G -Xms1G -jar server.jar nogui\n")
        except (requests.RequestException, OSError, ValueError, RuntimeError, ET.ParseError, subprocess.SubprocessError, zipfile.BadZipFile) as error:
            return {"ok": False, "msg": f"No se pudo instalar {clean_type.title()}: {error}"}

        if access_mode == "lan":
            network_note = f"Conéctate desde tu red local a {connect_address}."
        else:
            network_note = (
                f"Dirección para compartir: {connect_address}. "
                f"Para conexiones externas, configura el reenvío del puerto TCP {port_val} "
                "en tu router y permite Java en el firewall."
            )

        return {
            "ok": True,
            "name": clean_name,
            "path": srv_dir,
            "server_type": clean_type,
            "has_jar": os.path.isfile(os.path.join(srv_dir, "server.jar")),
            "address": connect_address,
            "msg": (
                f"Servidor {clean_type.title()} {clean_version} creado en {srv_dir}. "
                f"Modo {clean_game_mode}, dificultad {clean_difficulty}, máximo {max_players_val} jugadores. "
                f"{network_note}"
            ),
        }

    def list_local_servers(self):
        root = os.path.join(self.base_dir, "local_servers")
        os.makedirs(root, exist_ok=True)
        items = []
        local_ip = self._local_server_ip()
        for entry in sorted(os.listdir(root)):
            full_path = os.path.join(root, entry)
            if os.path.isdir(full_path):
                port = 25565
                properties = {}
                properties_path = os.path.join(full_path, "server.properties")
                try:
                    with open(properties_path, "r", encoding="utf-8") as file:
                        for line in file:
                            if line.lstrip().startswith("#"):
                                continue
                            key, separator, value = line.partition("=")
                            if not separator:
                                continue
                            key = key.strip()
                            value = value.strip()
                            properties[key] = value
                            if key == "server-port":
                                try:
                                    configured_port = int(value)
                                except ValueError:
                                    continue
                                if 1 <= configured_port <= 65535:
                                    port = configured_port
                except (OSError, UnicodeError):
                    pass
                game_mode = properties.get("gamemode", "survival")
                game_mode = {
                    "0": "survival",
                    "1": "creative",
                    "2": "adventure",
                    "3": "spectator",
                }.get(game_mode, game_mode)
                difficulty = properties.get("difficulty", "normal")
                difficulty = {
                    "0": "peaceful",
                    "1": "easy",
                    "2": "normal",
                    "3": "hard",
                }.get(difficulty, difficulty)
                items.append({
                    "name": entry,
                    "path": full_path,
                    "address": f"{local_ip}:{port}",
                    "game_mode": game_mode,
                    "difficulty": difficulty,
                    "max_players": properties.get("max-players", "20"),
                    "has_jar": os.path.isfile(os.path.join(full_path, "server.jar")),
                    "ready": any(
                        os.path.isfile(os.path.join(full_path, filename))
                        for filename in ("server.jar", "start.bat", "start.sh")
                    ),
                })
        return items

    def start_local_server(self, server_name):
        clean_name = (server_name or "").strip()
        if (
            not clean_name
            or clean_name in (".", "..")
            or clean_name != os.path.basename(clean_name)
            or any(not (char.isalnum() or char in (" ", "_", "-")) for char in clean_name)
        ):
            return {"ok": False, "msg": "El nombre del servidor no es válido."}

        srv_dir = os.path.join(self.base_dir, "local_servers", clean_name)
        jar_path = os.path.join(srv_dir, "server.jar")
        bat_path = os.path.join(srv_dir, "start.bat")
        shell_path = os.path.join(srv_dir, "start.sh")
        if platform.system() == "Windows":
            if os.path.isfile(bat_path):
                subprocess.Popen(["cmd", "/c", "start", "", "start.bat"], cwd=srv_dir)
            elif os.path.isfile(jar_path):
                subprocess.Popen(
                    ["java", "-Xmx2G", "-Xms1G", "-jar", "server.jar", "nogui"],
                    cwd=srv_dir,
                )
            else:
                return {"ok": False, "msg": f"No existe el archivo de inicio de {clean_name}."}
        else:
            if not os.path.isfile(shell_path):
                if not os.path.isfile(jar_path):
                    return {"ok": False, "msg": f"No existe un archivo de inicio para {clean_name}."}
                subprocess.Popen(
                    ["java", "-Xmx2G", "-Xms1G", "-jar", "server.jar", "nogui"],
                    cwd=srv_dir,
                )
            else:
                subprocess.Popen(["sh", "start.sh"], cwd=srv_dir)

        return {"ok": True, "msg": f"Arrancando servidor '{clean_name}'..."}

    def open_server_folder(self, server_name):
        clean_name = (server_name or "").strip()
        if (
            not clean_name
            or clean_name in (".", "..")
            or clean_name != os.path.basename(clean_name)
            or any(not (char.isalnum() or char in (" ", "_", "-")) for char in clean_name)
        ):
            return {"ok": False, "msg": "El nombre del servidor no es válido."}

        servers_root = os.path.realpath(os.path.join(self.base_dir, "local_servers"))
        srv_dir = os.path.realpath(os.path.join(servers_root, clean_name))
        if os.path.commonpath((servers_root, srv_dir)) != servers_root or not os.path.isdir(srv_dir):
            return {"ok": False, "msg": "No existe la carpeta del servidor."}

        system_name = platform.system()
        if system_name == "Windows":
            os.startfile(srv_dir)
        elif system_name == "Darwin":
            subprocess.Popen(["open", srv_dir])
        else:
            subprocess.Popen(["xdg-open", srv_dir])

        return {"ok": True, "msg": f"Carpeta de '{clean_name}' abierta."}

    def check_server_status(self, host, port=25565, timeout=2.0):
        clean_host = (host or "").strip()
        if not clean_host:
            return {"ok": False, "msg": "Escribe una IP o un dominio válido."}

        try:
            clean_port = int(port or 25565)
            timeout_value = float(timeout)
        except (TypeError, ValueError):
            return {"ok": False, "msg": "El puerto y el tiempo de espera deben ser números válidos."}

        if not 1 <= clean_port <= 65535:
            return {"ok": False, "msg": "El puerto debe estar entre 1 y 65535."}
        if timeout_value <= 0:
            return {"ok": False, "msg": "El tiempo de espera debe ser mayor que cero."}

        start_time = time.perf_counter()
        try:
            with socket.create_connection((clean_host, clean_port), timeout=timeout_value):
                ping_ms = round((time.perf_counter() - start_time) * 1000)
                return {
                    "ok": True,
                    "host": clean_host,
                    "port": clean_port,
                    "online": True,
                    "ping_ms": ping_ms,
                }
        except OSError as error:
            return {
                "ok": True,
                "host": clean_host,
                "port": clean_port,
                "online": False,
                "ping_ms": None,
                "error": str(error),
            }

    def _watch_minecraft_process(self, process):
        process.wait()
        with self._minecraft_lock:
            self._minecraft_processes = [
                running_process for running_process in self._minecraft_processes
                if running_process.poll() is None
            ]
            game_active = bool(self._minecraft_processes or self._minecraft_launches)
        if not game_active and window:
            window.evaluate_js("onMinecraftClosed()")

    def launch_game(self, username, version, ram_gb, server_ip="", loader="vanilla"):
        loader = str(loader or "vanilla").strip().lower()
        if loader not in {"vanilla", "fabric", "forge", "neoforge", "quilt"}:
            return {"ok": False, "msg": "El cargador seleccionado no está soportado."}
        with self._minecraft_lock:
            if self._launcher_update_applying:
                return {"ok": False, "msg": "El launcher se está actualizando; espera a que vuelva a abrirse."}
            self._minecraft_launches += 1

        def run_launch():
            launch_pending = True
            user = (username or "Player").strip()
            progress_state = {"max": 100, "current": 0, "status": "Preparando instalación..."}

            def set_status(text):
                progress_state["status"] = text
                self._emit_progress(text, progress_state["current"], progress_state["max"])

            def set_progress(value):
                progress_state["current"] = value
                self._emit_progress(progress_state["status"], value, progress_state["max"])

            def set_max(new_max):
                progress_state["max"] = new_max if new_max > 0 else 100
                self._emit_progress(
                    progress_state["status"],
                    progress_state["current"],
                    progress_state["max"],
                )

            callback = {
                "setStatus": set_status,
                "setProgress": set_progress,
                "setMax": set_max,
            }

            try:
                self._emit_progress(f"Verificando e instalando Minecraft {version}...", 5, 100)
                minecraft_launcher_lib.install.install_minecraft_version(
                    version, self.mc_dir, callback=callback
                )
                launch_version = version
                if loader != "vanilla":
                    self._emit_progress(
                        f"Instalando {loader.title()} para Minecraft {version}...",
                        5,
                        100,
                    )
                    mod_loader = minecraft_launcher_lib.mod_loader.get_mod_loader(loader)
                    java_command = minecraft_launcher_lib.command.get_minecraft_command(
                        version,
                        self.mc_dir,
                        minecraft_launcher_lib.utils.generate_test_options(),
                    )
                    launch_version = mod_loader.install(
                        version,
                        self.mc_dir,
                        callback=callback,
                        java=java_command[0],
                    )

                self._emit_progress("Configurando perfil y memoria...", 98, 100)
                options = {
                    "username": user,
                    "uuid": str(uuid.uuid3(uuid.NAMESPACE_DNS, user)),
                    "token": "0",
                    "jvmArguments": [f"-Xmx{int(ram_gb)}G", "-Xms2G"],
                }

                command = minecraft_launcher_lib.command.get_minecraft_command(
                    launch_version, self.mc_dir, options
                )
                if server_ip.strip():
                    command.extend(["--server", server_ip.strip(), "--port", "25565"])

                self._emit_progress(f"¡Minecraft {version} iniciado!", 100, 100)
                hidden_window_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if platform.system() == "Windows" else 0
                process = subprocess.Popen(
                    command,
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    creationflags=hidden_window_flags,
                )
                with self._minecraft_lock:
                    self._minecraft_processes.append(process)
                    self._minecraft_launches -= 1
                launch_pending = False
                threading.Thread(
                    target=self._watch_minecraft_process,
                    args=(process,),
                    daemon=True,
                ).start()
                if window:
                    window.evaluate_js("finishDownloadBar()")
            except Exception as e:
                if launch_pending:
                    with self._minecraft_lock:
                        self._minecraft_launches = max(0, self._minecraft_launches - 1)
                        game_active = bool(
                            self._minecraft_processes or self._minecraft_launches
                        )
                    if not game_active and window:
                        window.evaluate_js("onMinecraftClosed()")
                err = json.dumps(f"Error al iniciar: {e}")
                if window:
                    window.evaluate_js(f"failDownloadBar({err})")

        threading.Thread(target=run_launch, daemon=True).start()
        return "Iniciando proceso de descarga y lanzamiento..."


if __name__ == "__main__":
    api = LauncherAPI()
    window = webview.create_window(
        "Kraynor",
        url=os.path.join(api.resource_dir, "web", "index.html"),
        js_api=api,
        width=1300,
        height=800,
        min_size=(960, 620),
        background_color="#0d1017",
    )
    webview.start()