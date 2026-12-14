# ISyHive · Laboratorio local 0.1

Dos oficinas ficticias, tres roles simulados y un tablero SQLite. Usa Node.js 24.19 o una versión 24 posterior. Sin npm, Electron ni red. Ejecuta los comandos desde la carpeta descomprimida en Windows o Linux.

## Prueba automática

```
node demo.mjs
```

La prueba abre tres procesos MCP por entrada y salida estándar y comprueba el inicio, siete herramientas, códigos inválidos y usados, reintentos, reserva simultánea, respuesta del dueño, dos tareas y cierre. El ganador puede variar.

## Prueba manual

Abre tres terminales en la misma carpeta de la misma máquina. Usa un nombre de laboratorio común. Cada rol se declara al arrancar y cualquiera puede simularlo.

| Terminal | Comando |
|---|---|
| Aurora | `node consola.mjs isycode taller` |
| Bosque A | `node consola.mjs codex taller` |
| Bosque B | `node consola.mjs opencode taller` |

1. En Aurora escribe `/isyco link`. Copia el código de seis dígitos.
2. En Bosque A escribe `/isyco accept 123456` sustituyendo el ejemplo por ese código.
3. En Aurora escribe `/isyco send prueba-1 Revisar saludo`. Anota el id.
4. En ambos Bosques prueba `/isyco claim 1` con el id recibido. Solo uno reserva.
5. Desde el ganador escribe `/isyco reply 1 Saludo revisado`.
6. Consulta `/isyco status` en Aurora. El tablero se actualiza al consultar.
7. Cierra el enlace mediante `/isyco unlink`. Usa `exit` en cada consola para salir.

El código dura cinco minutos y el enlace treinta. La caducidad se comprueba al recibir operaciones. Salir de una consola conserva la sesión hasta el cierre o vencimiento. Un cierre retira el tablero activo y conserva el contador. Cada laboratorio usa un archivo local en labs/. La demo automática crea un laboratorio nuevo por ejecución. Usa únicamente texto ficticio. Los datos locales pueden permanecer en disco.

## Interfaz para pruebas

`node hive.mjs taller isycode` inicia un servidor de prueba MCP stdio. Los otros roles son codex y opencode. Implementa initialize, notifications/initialized, ping, tools/list y tools/call. Las herramientas son isyco_link, isyco_accept, isyco_status, isyco_send, isyco_claim, isyco_reply e isyco_unlink. El prefijo /isyco solo existe en consola.mjs.

La transacción SQLite BEGIN IMMEDIATE serializa reservas. Los reintentos usan oficina y referencia dentro de la sesión. Un título distinto con la misma referencia produce conflicto.

Es una simulación independiente. No autentica personas, no vincula computadoras, no ejecuta tareas ni instala integraciones. No utiliza permisos, secretos ni memoria de agentes reales. No compartas la base por red. Las pruebas realizadas en Windows no certifican Linux ni compatibilidad con clientes reales.
