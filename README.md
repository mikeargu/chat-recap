# chat-recap (nombre provisional)

Recap de 2026 de un chat de WhatsApp. Etapa 3: los números, los momentos que elige la IA y las tarjetas.

## Preparar el proyecto

Instala **Node.js 22.15 o posterior**. Si ya tienes el repositorio, empieza con `npm install` desde su raíz.

```sh
git clone https://github.com/mikeargu/chat-recap.git
cd chat-recap
npm install
npm run build
```

Guarda el ZIP o TXT exportado fuera del repositorio. El proyecto trae las instrucciones de Codex en `AGENTS.md` y la skill de Claude Code en `.claude/skills/chat-recap/`. Cada cliente las carga al abrir la carpeta local del proyecto.

## Instalar y usar con Codex

1. Si te falta Codex CLI, instálalo con `npm install -g @openai/codex`. Verifica con `codex --version`. [Instalación de Codex CLI](https://learn.chatgpt.com/docs/cli#install-codex)
2. Ejecuta `codex login` e inicia sesión con ChatGPT. `codex login status` muestra la sesión activa. Este paso habilita la lectura de Luna incluso si inicias el recap desde Codex en la app de escritorio. [Autenticación de Codex](https://learn.chatgpt.com/docs/auth)
3. Abre un chat nuevo de Codex **en la carpeta local de este proyecto**, o ejecuta `codex` desde su raíz. Escribe **«Haz el recap de "/ruta/al/chat.zip"»** con la ruta real. Codex carga el flujo de [AGENTS.md](AGENTS.md). [Instrucciones de proyecto en Codex](https://learn.chatgpt.com/docs/agent-configuration/agents-md)

Codex cuenta los mensajes localmente y, con tu permiso, llama a GPT-6 Luna para buscar momentos. También puedes iniciar la lectura desde la terminal.

```sh
node dist/src/cli/main.js contar "/ruta/al/chat.zip" --codex
# Solo si aceptas enviar el texto tachado a OpenAI:
node dist/src/cli/main.js preparar "/ruta/al/chat.zip" --codex
node dist/src/cli/main.js leer-codex --confirmar
node dist/src/cli/main.js finalistas
```

El filtro puede dejar pasar secretos. Si compartieron claves o códigos, usa `node dist/src/cli/main.js ver "/ruta/al/chat.zip"` para abrir las tarjetas de estadísticas. Desde el visor local puedes poner apodos, quitar tarjetas y descargarlas.

Ejecuta un recap a la vez. Si la lectura se interrumpe, repite `leer-codex --confirmar` con la misma preparación y versión. Ese comando retoma los bloques pendientes. `limpiar` borra los temporales. Con fechas ambiguas, añade `--orden dmy` o `--orden mdy` antes de `--codex`.

## Instalar y usar con Claude Code

1. Si te falta Claude Code, instala el cliente oficial. En macOS y Linux puedes usar `curl -fsSL https://claude.ai/install.sh | bash`. Verifica con `claude --version`. [Instalación de Claude Code](https://code.claude.com/docs/en/quickstart#step-1-install-claude-code)
2. Ejecuta `claude` desde la raíz del proyecto e inicia sesión cuando te lo pida. Claude Code carga la skill de `.claude/skills/chat-recap/SKILL.md` y el lector Haiku de `.claude/agents/chat-recap-reader.md`. [Skills de proyecto](https://code.claude.com/docs/en/skills#choose-where-skills-load) · [Subagentes de proyecto](https://code.claude.com/docs/en/sub-agents#choose-the-subagent-scope)
3. En el chat de Claude Code escribe `/chat-recap "/ruta/al/chat.zip"`. Si el comando no aparece entre las sugerencias al escribir `/`, abre una sesión nueva desde la raíz del proyecto y verifica que la carpeta `.claude` esté presente.

## Comprobar la distribución de Luna

Usa idealmente un chat ficticio que produzca **dos o más bloques**. Para que Codex deje visibles los datos de la prueba, pídele que al final reporte el número de mensajes y bloques de `contar` y `preparar`, las líneas de uso por bloque y el mensaje de cobertura final.

| Qué revisar | Qué debe aparecer |
| --- | --- |
| Plan antes del permiso | `contar` informa `N mensajes, B bloques` y el total de bytes tachados. `preparar` debe informar los mismos N y B. |
| Ejecución después del permiso | En una lectura nueva aparecen `GPT-6 Luna, bloque 1 de B` hasta `bloque B de B`. Cada bloque completado incluye su línea `Uso:` si Codex reporta el dato. |
| Cobertura final | `Lectura completa: B bloques de GPT-6 Luna.` Si aparece `Lectura parcial`, el reporte indica cuántos bloques quedaron leídos. |
| Uso de tokens | Suma las entradas y las salidas por separado. Los tokens en caché ya forman parte de la entrada. El uso varía con el chat y con las instrucciones de Codex. |
| Reanudación | Si la lectura falla en el bloque K, repetir `leer-codex --confirmar` debe empezar por el primer bloque pendiente. Los bloques válidos guardados se saltan. |

Para verificar el reparto de mensajes, los cortes y el límite de **196 608 bytes UTF-8 por bloque**, ejecuta las pruebas locales con datos ficticios. Comprueban que todos los IDs estén cubiertos, que el solapamiento sea de hasta siete mensajes cuando hace falta y que un corte en una pausa pueda continuar sin repetirlos.

```sh
npm run build
node --test dist/test/luna-blocks.test.js dist/test/ai-cli.test.js
```

## Contexto y costo de Luna

GPT-6 Luna admite **1,05 millones de tokens** de contexto en la API. Allí, una entrada de más de **272 000 tokens** duplica el precio de entrada y multiplica el de salida por 1,5 para toda esa solicitud. En Codex CLI 0.174.0 observamos **272 000 tokens** de ventana predeterminada para Luna. La lectura de este proyecto limita cada bloque a **192 KiB de texto UTF-8** y reserva margen para las instrucciones, Codex y la respuesta. [Ficha de GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) · [Modelos en Codex](https://learn.chatgpt.com/docs/models)

Cada bloque se envía una vez por entrada estándar, con fecha por día y un identificador corto por persona. Los cortes favorecen las pausas y repiten hasta siete mensajes cuando una conversación sigue activa. La lectura usa razonamiento bajo y devuelve IDs, puntuaciones y motivos breves. El CLI muestra los tokens reportados por Codex por bloque. En una prueba con tres mensajes ficticios, Codex reportó 10 720 tokens de entrada y 50 de salida, incluidas sus instrucciones.

En una simulación local de 40 000 mensajes cortos, la distribución pasó de 38 bloques para Haiku a 13 para Luna. El texto de entrada ocupó un 13 % menos bytes. El uso real de tokens depende del contenido de cada chat.

| Modalidad estándar | Entrada / 1 M | Entrada en caché / 1 M | Salida / 1 M |
| --- | ---: | ---: | ---: |
| Codex con créditos | 2,5 créditos | 0,25 créditos | 12,5 créditos |
| API de OpenAI | USD 0,10 | USD 0,01 | USD 0,50 |

El plan de ChatGPT tiene su propio cupo de uso. Para un procesamiento por lotes con integración directa a la API, Batch ofrece un 50 % de descuento y un plazo de hasta 24 horas. Este repositorio ejecuta la lectura con Codex CLI. [Precios de Codex](https://learn.chatgpt.com/docs/pricing) · [Precios de la API](https://developers.openai.com/api/docs/pricing) · [Batch API](https://developers.openai.com/api/docs/guides/batch)
