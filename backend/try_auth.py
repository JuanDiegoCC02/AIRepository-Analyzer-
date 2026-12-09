"""Prueba manual del sistema de autenticacion (Fase 7).

1. Terminal A (carpeta backend, venv activo):  python manage.py runserver
2. Terminal B (carpeta backend, venv activo):  python try_auth.py

Crea un usuario de prueba, inicia sesion, consulta /me/, renueva el token,
comprueba que el token viejo ya no sirve y cierra la sesion.
Usa solo la libreria estandar. La contrasena se pide por teclado y no se
guarda en ningun archivo.
"""
import getpass
import json
import urllib.error
import urllib.request

BASE = "http://127.0.0.1:8000/api/auth"


def call(method, path, payload=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(payload).encode() if payload is not None else None
    request = urllib.request.Request(
        f"{BASE}{path}", data=data, headers=headers, method=method
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            raw = response.read()
            return response.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            return error.code, json.loads(raw)
        except ValueError:
            return error.code, None


def check(name, condition, detail=""):
    print(f"[{'OK' if condition else 'FALLO'}] {name} {detail}")
    return condition


username = input("Usuario de prueba (3 a 30 caracteres): ").strip()
password = getpass.getpass("Contrasena (no se muestra): ")

status, body = call("POST", "/register/", {"username": username, "password": password})
check("1. Registro -> 201 (o 400 si ya existe)", status in (201, 400), f"(status {status})")
if status == 400:
    print("   detalle:", json.dumps(body, ensure_ascii=False))

status, tokens = call("POST", "/token/", {"username": username, "password": password})
if not check("2. Login -> 200 con access y refresh", status == 200 and "access" in tokens, f"(status {status})"):
    raise SystemExit("No se pudo iniciar sesion; revisa usuario y contrasena.")

status, body = call("GET", "/me/", token=tokens["access"])
check("3. /me/ con el token -> 200 y mi usuario", status == 200 and body.get("username") == username, f"(status {status})")

status, _ = call("GET", "/me/")
check("4. /me/ sin token -> 401", status == 401, f"(status {status})")

status, new_tokens = call("POST", "/token/refresh/", {"refresh": tokens["refresh"]})
check("5. Refresh -> 200 con tokens nuevos", status == 200 and new_tokens.get("refresh") != tokens["refresh"], f"(status {status})")

status, _ = call("POST", "/token/refresh/", {"refresh": tokens["refresh"]})
check("6. El refresh viejo ya no sirve -> 401", status == 401, f"(status {status})")

status, _ = call("POST", "/logout/", {"refresh": new_tokens["refresh"]}, token=new_tokens["access"])
check("7. Logout -> 204", status == 204, f"(status {status})")

status, _ = call("POST", "/token/refresh/", {"refresh": new_tokens["refresh"]})
check("8. Despues del logout el refresh no sirve -> 401", status == 401, f"(status {status})")
