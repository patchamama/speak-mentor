# Translation, voice and local models

Branch: `main` (publish per phase, approved with the plan). Delivery: one release per phase. Tests: `cd frontend && npm test -- --run && npm run lint && npm run build`.

## Specs

- S1: "que se unan las líneas que aparecen cortadas en el texto de entrada, así como las lineas en blanco, pues sino se traduce línea a línea y eso no es correcto"
- S2: "En la traducción obtenida que se obtenga un markdown y que se renderice el markdown visualmente y si es posible que se mejore poniendo subtitulos"
- S3: "Agrega una casilla para que se pueda opcionalmente cambiar el prompt y que se simplifiquen las oraciones en la traducción haciéndose más simples, pero siempre manteniendo el contenido original lo más fiable posible"
- S4: "Poder agregar varias api diferentes opcionalmente compatibles con openai externas, como ollama y otras, con enlace para testear y listar modelos y que se permita seleccionar el modelo, así sí se especifica más de un modelo, que aparezca siempre visible los modelos a elegir para seleccionar uno"
- S5: "Agregar también modelos de transcripción que funcionan por cpu y gpu con macosx así como otros sistemas operativos que aunque se usen para transcribir, que se pueda adaptar para ser usado como traductor y las otras opciones que aparecen aquí como alternativa, sin tener que usar modelos de pago". Agreed reading: Whisper transcribes only; text work uses a local server (OpenAI-compatible) or in-browser models. Both routes.
- S6: "Agregar también opción de leer original y traducción en el idioma usando el tts del navegador, o modelo llm si lo soporta"

## Tasks

- T1 (S1, S2, S3, S6 browser TTS) v0.9.0 — inline — done (47ff4d9; 141 tests, lint, build, browser smoke)
- T2 (S4, S6 model TTS) v0.10.0 — inline, independent verifier (keys: risk 2) — done (c1b94ef; 152 tests, lint, build, Ollama smoke; 1 blocker fixed and rechecked)
- T3 (S5 transcription) v0.11.0 — inline — done (f627e3a; 154 tests, lint, build, real browser transcription)
- T4 (S5 in-browser text models) v0.12.0 — inline, independent verifier (dependencies: risk 5) — done (332b813; 163 tests, lint, build, real browser translation; 2 blockers fixed and rechecked)

## Log

- L1 (2026-12-10): "mejora que cuando se vaya a hacer la traducción en la pestaña traducción [...]" (full request quoted in S1-S6).
- L2: Model route answer: "1 y 2" (Whisper + local LLM, and everything in the browser).
- L3: Plan approved (`~/.claude/plans/mejora-que-cuando-se-clever-kurzweil-of-de3364ee-7aff-470f-bf1b-15e48530d48d.md`).
- L4 (2026-12-10): "termina con lo pendiente": input preview without raw HTML, zod 4.6 (audit), ONNX Runtime served by the app. 165 tests, lint, build, 0 audit findings; CPU-only and microphone paths checked in a real browser; zod upgrade verified independently (no blockers). Release v0.12.1.
- L5 (2026-12-10): "usa: Traduccion sin LLM externo [...] OPUS-MT (Helsinki-NLP), en version Xenova/opus-mt-*, con Transformers.js sobre WASM (CPU) y cuantizado q8. para si no se tiene un llm externo configurado pero tambien para testear que aparezca esta opcion a elegir dentro de los traductores y que funcione con el prompt en cada apartado si admite prompt." OPUS-MT takes no prompt: translation only, prompt options disabled. Released v0.13.0 (172 tests, lint, build, real browser de-es and es-de). Risk: none beyond the requested fallback.
