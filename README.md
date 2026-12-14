# EVA CONTROL — PWA para Android

Aplicación personal para registrar jornadas laborales de EVA (Sport Virtual Arenas). Está construida con HTML, CSS y JavaScript nativo, y utiliza IndexedDB para guardar los datos en el dispositivo.

## Funciones incluidas

- Registrar entrada y salida con fecha y hora local.
- Cierre de jornada después de medianoche.
- Descuento automático de 60 minutos por jornada completada (el neto nunca queda por debajo de cero).
- Marcar días de descanso.
- Crear, editar y eliminar registros y observaciones.
- Calendario mensual, historial con filtros y estadísticas.
- Acumulados semanal (lunes a domingo), quincenal (1–15 y 16–fin de mes) y mensual.
- Informes PDF y Excel `.xlsx` generados en el propio dispositivo.
- Copia de seguridad JSON y restauración (reemplaza los registros existentes; conserva el PIN local).
- PIN de 4 a 8 dígitos, derivado con PBKDF2-SHA-256. Bloqueo al abrir y bloqueo automático tras permanecer fuera de la app más de dos minutos.
- Service Worker y caché de archivos para funcionamiento sin conexión después de la primera carga.

## Publicar gratis en GitHub Pages

1. Entra a https://github.com y crea un repositorio público llamado `eva-control`.
2. Descomprime este ZIP en tu computador. Sube **el contenido** de la carpeta `eva-control` a la raíz del repositorio. Deben quedar `index.html`, `styles.css`, `sw.js`, `manifest.webmanifest`, `js/` e `icons/` directamente en la raíz.
3. En GitHub abre **Settings → Pages**.
4. En **Build and deployment**, selecciona **Deploy from a branch**.
5. Selecciona la rama `main` y la carpeta `/ (root)`. Guarda.
6. Espera a que GitHub muestre la dirección publicada, normalmente `https://TU-USUARIO.github.io/eva-control/`.
7. Abre esa dirección una primera vez con Internet. Crea tu PIN y espera a que cargue completamente para que el Service Worker guarde los archivos.

GitHub Pages ofrece alojamiento estático gratuito y HTTPS. No requiere backend ni cuenta de pago.

## Instalar en Samsung Android

1. Abre la dirección publicada en **Google Chrome** del Samsung.
2. Pulsa el menú de tres puntos (⋮).
3. Selecciona **Instalar aplicación** o **Añadir a pantalla de inicio** (el texto puede variar según Chrome).
4. Confirma la instalación. El icono EVA CONTROL aparecerá en la pantalla de aplicaciones o inicio.
5. Abre la aplicación desde el icono y crea tu PIN si es el primer uso.
6. Para comprobar el modo sin conexión, abre la aplicación una vez con Internet, ciérrala y prueba activar el modo avión.

## Uso

- Pulsa **Registrar entrada** al comenzar.
- Pulsa **Registrar salida** al terminar. La aplicación calculará el tiempo total y descontará una hora.
- En Calendario puedes seleccionar cualquier fecha, agregar una jornada o marcar descanso.
- En Historial puedes filtrar, editar y eliminar registros.
- En Estadísticas puedes consultar semana, quincena o mes.
- En Informes elige fechas y descarga PDF o Excel.
- En Ajustes exporta copias JSON periódicamente. Guarda las copias fuera del teléfono.

## Datos, privacidad y límites importantes

- Los datos se guardan en IndexedDB del navegador/perfil de Chrome en ese dispositivo. No se sincronizan automáticamente con otros teléfonos ni con una cuenta en la nube.
- Si borras los datos del sitio, desinstalas y eliminas el almacenamiento del navegador o pierdes el dispositivo, podrías perder los registros. Exporta copias de seguridad con frecuencia.
- El PIN protege el acceso a la interfaz, pero no cifra la base de datos de IndexedDB. No lo consideres una caja fuerte para información altamente sensible.
- El modo sin conexión funciona después de la primera visita online y de que el Service Worker haya instalado correctamente la caché.
- La instalación PWA y la Web Crypto API requieren un contexto seguro: HTTPS (GitHub Pages lo proporciona) o localhost durante desarrollo.
- El descanso se descuenta una sola vez por jornada completada. Si la jornada dura menos de una hora, las horas netas quedan en cero.

## Desarrollo local y pruebas

Para servir la aplicación localmente, desde esta carpeta ejecuta:

```bash
python -m http.server 8000
```

Abre `http://localhost:8000` en Chrome. El localhost se considera contexto seguro para Service Worker y Web Crypto.

Las pruebas unitarias de los cálculos se encuentran en `tests/core.test.js`. Ejecuta:

```bash
npm test
```

No abras `index.html` directamente como archivo (`file://`), porque IndexedDB, Service Worker y Web Crypto necesitan un servidor.
