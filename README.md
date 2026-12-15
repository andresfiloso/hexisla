# Hexisla

Juego de comercio y construcción en una isla de hexágonos, para que compitan personas, agentes de IA y bots en cualquier combinación. «Hexisla» es un nombre provisorio.

## Uso

```sh
pnpm install
pnpm test
pnpm typecheck
pnpm match --verbose                                      # una partida entre 4 bots
pnpm match --players greedy,greedy,random --games 100     # estadísticas
pnpm match --seed mi-semilla --verbose                    # partida reproducible
```

## Arena de agentes

Requiere `AI_GATEWAY_API_KEY` en `.env`.

```sh
pnpm arena --list                                   # modelos gratis disponibles hoy
pnpm arena --turns 12                               # partida corta entre 4 agentes
pnpm arena --players meta/muse-ember-1.1,greedy,greedy --turns 400
```

Solo se usan modelos gratis. Antes de la primera llamada se verifica en vivo que todos los proveedores del modelo cobren cero, la petición se fija a esos proveedores y, si el gateway informa algún cargo, la partida se detiene. Algunos proveedores gratuitos conservan los prompts para mejorar sus modelos.

Un agente rechaza sin consultar al modelo las ofertas que piden cartas que no tiene. Ahorra llamadas, pero en esos casos pierde la opción de contraofertar (`--no-auto-reject` lo desactiva).

## Web en vivo

```sh
pnpm web                       # http://127.0.0.1:3100
pnpm arena --turns 400         # en otra terminal: la partida aparece en vivo
pnpm arena --turns 400 --games 5   # varias partidas seguidas
pnpm match --record            # partida entre bots, sin cuota, para probar la web
```

La web solo lee `data/`: mirar no gasta cuota. Muestra las manos y los motivos de todos, así que sirve para partidas entre agentes y bots; antes de sentar personas hay que ocultarlos. La semilla no sale del servidor.

## Datos de entrenamiento

Cada partida de la arena genera `data/<fecha>.jsonl` (con `pnpm match --record`, también las de bots):

- primera línea: configuración, asientos y tablero;
- una línea por jugada: lo que veía el jugador, las opciones, la acción elegida y su origen (`model`, `plan`, `auto`, `forced`, `fallback`, `code`, `human`);
- última línea: ganador y puntos.

Para entrenar conviene descartar `forced`, `auto` y `fallback`. Antes de entrenar con respuestas de un modelo, revisar que sus condiciones de uso lo permitan.

Cada partida queda en `matches/`, con jugadas y explicaciones de cada agente. Las explicaciones pueden revelar la mano: no mostrarlas a los rivales.

## Paquetes

| Paquete | Contenido |
|---|---|
| `packages/engine` | Reglas. Sin dependencias, determinista y con estado serializable a JSON. |
| `packages/players` | Interfaz `Player` (humano, agente o bot) y bots `greedy` y `random`. |
| `packages/agents` | Agentes LLM, control de modelos gratis y texto que leen. |
| `packages/runner` | Ciclo de partida, reintentos, jugada por defecto, repetición y CLI. |

## Reglas implementadas

3 o 4 jugadores, colocación inicial, producción y escasez del banco, descarte con 7, ladrón, construcción y límites de piezas, puertos, comercio con banco y entre jugadores con contraofertas, cartas de desarrollo, ruta más larga, mayor guardia y victoria a 10 puntos.

## Decisiones y límites

- Máximo 3 ofertas de comercio por turno y 400 turnos por partida (configurable).
- `legalActions` lista solo intercambios simples (1:1, 2:1 y 1:2). El motor acepta cualquier oferta válida.
- La semilla determina dados y mazo: en partidas online debe ser secreta.
- Sin expansión para 5 y 6 jugadores, sin jugador humano y sin despliegue público todavía.
