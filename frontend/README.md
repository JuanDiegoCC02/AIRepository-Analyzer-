# Frontend: AI Repository Analyzer

React + Vite + JavaScript. Habla con la API de Django (`/api`) usando JWT.

## Puesta en marcha

```powershell
npm install
Copy-Item .env.example .env
npm test
npm run dev        # http://localhost:5173
```

El backend debe estar corriendo en `VITE_API_URL` (por defecto `http://127.0.0.1:8000/api`).
Abre siempre `http://localhost:5173` (no `127.0.0.1:5173`): es el origen permitido por CORS.

## Seguridad

- El token de acceso vive solo en memoria; el de refresco en `sessionStorage`
  (se borra al cerrar la pestaña). Un XSS podría leerlo: por eso todo texto de la
  API se pinta como texto de React (nunca `dangerouslySetInnerHTML`) y los enlaces
  a GitHub se validan con `isSafeGithubUrl`.
- El token solo se envía a rutas de la API (`buildUrl` rechaza URLs externas).
- La renovación del token es de una sola petición a la vez (el backend rota el refresh).
- En producción sirve el sitio por HTTPS con cabeceras `Content-Security-Policy`
  (`default-src 'self'; connect-src 'self' <URL de la API>`), `X-Content-Type-Options: nosniff`
  y `frame-ancestors 'none'`.

## Estructura

`src/lib` lógica pura y testeada (`npm test`), `src/context` sesión, `src/components` y `src/pages` la interfaz.
