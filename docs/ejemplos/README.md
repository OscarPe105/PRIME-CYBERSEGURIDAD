# CSV de ejemplo basado en un escáner de vulnerabilidades

**Estado:** ilustrativo. Ninguno de estos archivos es el resultado de una exploración ejecutada, y no deben presentarse como hallazgos de pentesting ni como evidencia E21.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `escaner_openvas_ejemplo.csv` | Cómo se vería la exportación CSV de un escáner (columnas al estilo Greenbone/OpenVAS), con 15 hallazgos sobre los hosts del laboratorio. |
| `prime_desde_escaner_ejemplo.csv` | El mismo contenido ya normalizado al formato que importa PRIME (15 columnas, 15 filas). Validado con `CsvImporter`: se importa sin errores. |

## ¿De dónde sale el CSV de PRIME?

PRIME **no escanea ni se conecta a escáneres** (el alcance lo excluye: no procesa PDF de escáner ni conectores comerciales). El CSV lo prepara una persona:

1. Un **escáner** o herramienta de prueba produce la lista cruda de hallazgos.
2. El **técnico/analista** la normaliza al formato de PRIME y **añade lo que el escáner no sabe**: zona y valoración DREAD.
3. Se importa en PRIME, que calcula el IRC con la política `PRIME-1.0`.

## Qué aporta cada parte

| Campo de PRIME | Origen |
| --- | --- |
| `cve`, `asset`, `product`, `version` | Escáner (CVEs, Hostname/IP, Affected Software/OS). |
| `cvss` | Se calcula desde `cvss_vector` con una librería verificada. |
| `cvss_vector` (v4.0) | Analista. Los escáneres exportan CVSS v2/v3, no v4: PRIME exige v4.0, así que el vector hay que consultarlo (NVD/FIRST) o declararlo. |
| `zone` | Analista (según el inventario de red). |
| `damage`, `exploitability`, `reproducibility`, `affected_users`, `discoverability` | Analista. DREAD es juicio humano, ninguna herramienta lo entrega. |
| `justification` | Analista. |

## Herramientas que pueden generar la entrada real

- **Greenbone/OpenVAS** (gratuita): exporta CSV con host, puerto, CVEs y severidad. Es la que mejor encaja con los Windows heredados del laboratorio.
- **Nessus Essentials**: exporta CSV con Plugin ID, CVE, Host, Risk y descripción.
- **Nmap** (`-sV` y script `vulners`): descubre puertos y versiones. Sirve para la evidencia E21 (pruebas de puertos).

## Límites de estos ejemplos

- Los productos, versiones y puertos son plausibles, pero **no se obtuvieron de las máquinas**: hay que sustituirlos por la salida real del escáner.
- De las direcciones IP, solo `10.77.10.10` (PRIME-WS2008R2) procede del inventario del laboratorio; las demás son marcadores.
- Los CVSS v3 de la columna `CVSS` del archivo crudo son los valores públicos habituales de cada CVE.
- Los vectores CVSS 4.0 son estimaciones declaradas, no valores oficiales de NVD/FIRST.
- Los tres hallazgos sin CVE (SMB sin firma, RDP sin NLA, TLS obsoleto) representan configuraciones que un escáner también reporta.
- Los valores DREAD son de ejemplo.
