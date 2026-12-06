# ProClima Termomecánica SRL — App de mantenimiento de aires acondicionados

Web app para el celular del técnico. Gratis: corre en Google Apps Script y guarda todo en una planilla de Google Sheets.

- **Clientes** con sus equipos (tipo, inverter sí/no, marca, modelo, capacidad, refrigerante, serie, ubicación).
- **Nuevo service** en 4 pasos: cliente/equipo → revisión sobre el dibujo (interior y exterior) → mediciones y trabajo → cierre.
- Tipos con dibujo propio: chiller (agua helada) + fan coils, split de pared, cassette, piso-techo, baja silueta/ductos, multi split/VRF, central/roof-top, ventana, autocontenido (por aire) y autocontenido con torre de enfriamiento (por agua). Las partes cambian según sea inverter u on/off.
- **Reporte**: queda en la planilla, se genera el PDF en Drive y sale por WhatsApp con dos links: la versión web (el cliente la abre sin loguearse) y el PDF.
- **Aviso de fallas del cliente**: link público `URL-de-la-app?falla` (para Instagram, WhatsApp o un sticker con QR en el equipo). El cliente toca el problema (no enfría, hace ruido, sopla fuerte, gotea, etc.), deja sus datos, y el pedido queda en la pestaña **Pedidos** + se abre WhatsApp hacia el número de la empresa (`TELEFONO` en Config, con código de país: `5491145678901`).
- **Fotos**: en cada parte (antes/después) y generales (antes, después, placa de datos). Se achican en el celular (~200 KB c/u), se suben a la carpeta `Fotos` de Drive al guardar el reporte y aparecen en el reporte web y en el PDF.
- **Sistemas centrales con varias unidades** (VRV/VRF, chiller con fan coils, central dividido): en el equipo se cargan sus unidades interiores (tipo + ubicación). En el service hay una pestaña por unidad y sale **un solo reporte** con todo.
- **Contratos**: cada equipo puede tener frecuencia (mensual, trimestral, etc.). En Clientes aparecen arriba los mantenimientos **vencidos** y los que vencen en 15 días, y la pestaña muestra cuántos hay vencidos.
- **Aviso de partes sin revisar** antes de guardar el reporte, con acceso directo a cada unidad que falta.
- El técnico entra con un PIN. Un cliente solo puede ver su propio reporte, con un link que no se puede adivinar.

## Instalación (una sola vez, ~10 minutos)

1. Creá una planilla nueva en Google Sheets (con la cuenta de Google de la empresa).
2. Menú **Extensiones → Apps Script**.
3. En `Code.gs` borrá lo que haya y pegá el contenido de `Code.gs` de esta carpeta.
4. Botón **+** → **HTML** → nombre `Index` (sin `.html`) → pegá el contenido de `Index.html`.
5. Guardá. Arriba elegí la función `setup` y tocá **▶ Ejecutar**. Aceptá los permisos (Google avisa "app no verificada": **Configuración avanzada → Ir a…**). Esto crea las hojas `Clientes`, `Equipos`, `Reportes`, `Config` y una carpeta en Drive para los PDF.
6. En la hoja **Config** cambiá:
   - `EMPRESA`: ya viene `ProClima Termomecánica SRL` (es el nombre que sale en la app, los reportes y el PDF).
   - `TELEFONO`: ya viene `5491169415916`. Es el WhatsApp que recibe los avisos de falla: cambialo si tiene que ser el otro número.
   - `EMAIL`, `HORARIO`, `LEMA`: ya vienen con los datos del folleto; salen en el reporte y en el formulario de fallas.
   - `PIN`: **cambiá el 1234**.
7. En Apps Script: **Implementar → Nueva implementación → tipo: Aplicación web**
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario** (si no, el cliente no puede abrir su reporte)
8. Copiá la URL que te da (termina en `/exec`). Esa es la app.
9. En el celular del técnico abrí la URL en Chrome → menú ⋮ → **Agregar a la pantalla principal**.

### Logo
Subí el logo (PNG o JPG) a Google Drive, abrilo, copiá el ID que aparece en la dirección (lo que está entre `/d/` y `/view`) y pegalo en Config → `LOGO_ID`. Sale en el reporte web y en el PDF.

### Cuando cambies el código
Si la actualización agrega hojas nuevas (por ejemplo `Pedidos`), volvé a ejecutar `setup` una vez: no borra nada.

**Implementar → Gestionar implementaciones → ✎ → Versión: Nueva versión → Implementar.** Así la URL sigue siendo la misma.

## Para tener en cuenta

- **Teléfono de WhatsApp**: cargalo con código de área sin 0 ni 15 (ej: `1145678901`). La app agrega el `549`.
- **Arriba de la app**, Google muestra un cartel "Esta aplicación fue creada por un usuario de Google Apps Script". No se puede sacar en la versión gratis.
- **Hace falta internet** para guardar. Si se corta la señal en medio del service, lo cargado queda guardado en el celular como borrador y se puede seguir después.
- **Límites gratis de Google**: alcanzan de sobra para una empresa chica (miles de reportes).
- **Modo demo**: si abrís `Index.html` directo en el navegador (sin Apps Script) funciona con datos de prueba, PIN `1234`.
