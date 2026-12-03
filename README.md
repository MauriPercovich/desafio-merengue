# Desafío Merengue 2026

Gameshow en vivo para la fiesta de fin de año del **Real Merengual FC** (4 equipos, ~10 personas cada uno). Es como un Kahoot hecho a medida: la tele muestra el juego, cada equipo responde desde el celular de su capitán y el conductor maneja todo desde su celular.

**Stack:** Next.js 16 en Vercel + Supabase (base de datos, tiempo real y archivos). Todo entra en los planes gratuitos.

## Pantallas

| Ruta | Quién la usa | Contraseña |
|---|---|---|
| `/tv` | Compu conectada a la tele/proyector | Sí |
| `/control` | Celular (o compu) del conductor | Sí |
| `/admin` | Para cargar preguntas, fotos, audios, videos, participantes y equipos | Sí |
| `/equipo/<código>` | Celular del capitán de cada equipo (se entra por QR) | No (el código es secreto) |
| `/mi-equipo` | Cualquiera: busca su nombre y ve su equipo | No |

## Puesta en marcha (una sola vez)

### 1. Supabase
1. Creá un proyecto en [supabase.com](https://supabase.com). La región más cercana es São Paulo.
2. En **SQL Editor**, pegá y corré `supabase/setup.sql`. Crea las tablas, las funciones, la seguridad, el tiempo real y el bucket `media`, y carga los 4 equipos, las 5 rondas y las 37 preguntas del resumen (es `schema.sql` + `seed.sql` juntos).
3. Copiá la *Project URL* (botón **Connect**) y las claves *publishable* y *secret* (Project Settings → API Keys).

> ⚠️ Correr `setup.sql` de nuevo **borra todo** (incluidas las preguntas). Usalo solo para empezar de cero.

### 2. Vercel
1. Importá el repo en Vercel.
2. En **Environment Variables**, cargá estas cuatro (está la plantilla en `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL` (botón **Connect** del proyecto)
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`, en Project Settings → API Keys)
   - `SUPABASE_SECRET_KEY` (`sb_secret_...`, mismo lugar; solo en el servidor, nunca en el código ni en el chat)
   - `ADMIN_PASSWORD` (la contraseña de `/tv`, `/control` y `/admin`)
3. Deploy.

### Local
```bash
npm install
cp .env.example .env.local   # completar con los datos de Supabase
npm run dev
```

## Antes de la fiesta (desde `/admin`)
- **Participantes y equipos:** pegá la lista de las ~40 personas (`Nombre, CATEGORÍA`, una por línea) y tocá **Repartir equilibrado**. Después podés mover personas a mano, marcar al capitán (★) y cambiar el nombre y el color de cada equipo.
  Las categorías son: FU fundador · HH hincha histórico · HN hincha nuevo · FE femenino · JN jugador nuevo · JT jugador con trayectoria.
- **Preguntas:** lo que dice `[COMPLETAR]` o `[REVISAR]` está marcado en la lista ("N por completar"). Ahí se suben las fotos, los audios y los videos (hasta 50 MB cada uno).
  En los **videos cortados**, pausás el video donde se tiene que cortar y tocás **Cortar en este segundo**.
- **Ordenar:** los ítems se cargan **en el orden correcto**. El juego los mezcla solo.
- **Links y QR:** están los QR de cada capitán para imprimir. Si uno se filtra, se genera uno nuevo.

## Cómo se juega (conductor)
1. En la tele, abrí `/tv` y tocá la pantalla una vez. Eso activa el sonido y la pantalla completa.
2. Desde `/control`: **Portada → Sumate (QR) → Equipos**. Los capitanes escanean su QR y arriba ves cuántos están conectados.
3. **EMPEZAR EL JUEGO ›** muestra la intro de la ronda 1. Después: **MOSTRAR PREGUNTA → INICIAR CRONÓMETRO → REVELAR → SIGUIENTE PREGUNTA ›**.
4. Cuándo corrige el conductor:
   - **Al frente / pulsador / consignas por equipo:** con ✓ / ✗ por equipo.
   - **Actuación:** primero elegís **qué equipo actúa**. Solo ese celular recibe la consigna secreta (mantener apretado para ver). Después **INICIAR → TERMINAR ACTUACIÓN → ✓/✗**, y repetís con el siguiente equipo.
5. **Final con apuestas:** primero los equipos apuestan sin ver la consigna. Después **CERRAR APUESTAS Y MOSTRAR CONSIGNA**. Si aciertan suman lo apostado; si fallan, lo pierden.
6. En la pestaña **Puntos** se suman o restan puntos a mano, se puede **deshacer** y está **Reiniciar el juego**.

## Reglas de puntaje
- **Opción múltiple y video:** los puntos de la pregunta (1000 por defecto) × velocidad. Respondiendo al instante se lleva el 100 %; en el último segundo, el 50 %.
- **x2:** duplica. Se puede activar en vivo desde el control.
- **Ordenar:** los puntos de la pregunta repartidos según cuántos ítems quedaron en su lugar. Con apuesta, solo gana el orden perfecto (el conductor puede corregir con ✓/✗).
- **Apuestas:** hasta la mitad de los puntos del equipo, con un mínimo de 500 aunque tenga 0. Nunca se baja de 0.

## Si algo falla en vivo
- Si se corta el tiempo real, todas las pantallas se actualizan solas cada 4 segundos.
- Si un capitán cierra el navegador, vuelve a escanear el QR y sigue donde estaba.
- Cualquier error de puntos se arregla desde **Puntos** (± o Deshacer).
