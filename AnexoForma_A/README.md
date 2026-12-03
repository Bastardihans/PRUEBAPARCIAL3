# ContentFlow — EP3 Forma A

Proyecto de análisis de datos NoSQL con MongoDB Atlas, Apache NiFi y Atlas Charts para la evaluación BDY0101.

## Estructura

```text
AnexoForma_A/
├── docker-compose.yml
├── README.md
├── datos/
│   ├── usuarios.json
│   ├── publicaciones.json
│   ├── reacciones.json
│   ├── comentarios.json
│   ├── campanas.json
│   ├── cargar.js
│   ├── NiFi_Flow.json
│   └── actualizar.js
└── evidencias/
    ├── 01_dashboard_actual.png
    ├── 02_kpi_k1_configuracion.png
    ├── 03_filtro_categoria.png
    ├── 04_v1_interacciones_categoria.png
    └── 05_v2_interacciones_hora.png
```

## Requisitos

- Docker Desktop con Docker Compose.
- Un clúster activo de MongoDB Atlas.
- Un usuario de base de datos con permisos de lectura y escritura en `contentflow` y `contentflow_analitica`.
- La IP de salida agregada en Atlas Network Access.
- Apache NiFi y acceso a Atlas Charts para completar el flujo y el dashboard.

No guardes contraseñas ni URI con credenciales en este repositorio. Usa las variables de entorno de la sesión local y escribe la contraseña cuando `mongosh` la solicite.

## Cargar el dataset en Atlas

Desde PowerShell, en la carpeta raíz `AnexoForma_A`, define la URI del clúster (solo host, sin usuario ni contraseña) y el nombre del usuario de base de datos:

```powershell
$env:MONGODB_URI = "mongodb+srv://cluster0.xxxxx.mongodb.net/"
$env:MONGODB_USERNAME = "usuario_de_base_de_datos"
```

Reemplaza los valores de ejemplo por los datos de tu clúster y usuario. No escribas los signos `< >` ni añadas la contraseña a la URI.

El servicio `mongo-shell` proporciona `mongosh` 8.0 y monta `datos/` en modo de solo lectura. Para la carga inicial:

```powershell
docker compose run --rm mongo-shell $env:MONGODB_URI --apiVersion 1 --username $env:MONGODB_USERNAME --file /datos/cargar.js
```

`cargar.js` elimina y vuelve a insertar las cinco colecciones de origen. **No lo ejecutes para una actualización normal**: solo úsalo para la carga inicial o cuando intencionalmente quieras reemplazar los datos fuente.

## Limpieza con NiFi

El flujo exportado está en `datos/NiFi_Flow.json`. Su secuencia es:

```text
GetMongo → QueryRecord → PutMongoRecord
```

Lee `contentflow.reacciones`, aplica `SELECT DISTINCT usuario_id, publicacion_id, tipo_reaccion, fecha` y escribe en `contentflow.reacciones_limpias`. En Windows, inicia NiFi desde la carpeta `bin` de tu instalación con:

```powershell
.\nifi.cmd start
```

Abre `https://localhost:8443/nifi`, confirma que los servicios de controlador estén configurados para tu entorno y revisa las colas antes de iniciar los procesadores. Al importar el flujo en otra instalación, configura allí las credenciales; no las añadas al JSON ni al repositorio.

## Crear o actualizar las colecciones analíticas

Con el usuario conectado y el dataset fuente cargado, ejecuta:

```powershell
docker compose run --rm mongo-shell $env:MONGODB_URI --apiVersion 1 --username $env:MONGODB_USERNAME --file /datos/actualizar.js
```

El script construye en `contentflow_analitica` las colecciones `interacciones_publicacion`, `actividad_usuario` y `cumplimiento_campanas` mediante pipelines que terminan en `$out`. `$out` reemplaza la colección destino al completar cada pipeline. Comprueba los conteos de las tres colecciones después de cada ejecución; no des por terminada una ejecución si aparece un error de conexión.

## Atlas Charts

El dashboard requerido se titula **ContentFlow – Panel de interacción** y debe consumir únicamente `contentflow_analitica`. La pauta pide K1–K4, V1–V5, un filtro de dashboard por `categoria` y actualización automática. Las capturas disponibles están en `evidencias/`.

## Estado de avance verificado

Este repositorio aún es un avance, no una entrega final:

- Se observó `interacciones_publicacion`: 600 documentos.
- K1 muestra un promedio de 10,6116666667 interacciones por publicación; la meta es ≥10.
- V1 y V2, y el filtro `categoria`, están configurados en Atlas Charts.
- En la última consulta de Atlas, `actividad_usuario` y `cumplimiento_campanas` no estaban creadas; K2–K4 y V3–V5 siguen pendientes.
- La ejecución completa de `actualizar.js` ha terminado con `MongoNetworkError`; vuelve a verificar los conteos antes de informar resultados.
- La evidencia de automatización con 20 reacciones y capturas antes/después, la verificación de autoactualización, y una captura del canvas NiFi aún están pendientes.

## Entrega

Completa primero los componentes pendientes, actualiza este estado con resultados verificados y finaliza el informe PDF de máximo 12 páginas. No incluyas credenciales, contraseñas ni URI con secretos.
