-- =====================================================================
-- DESAFÍO MERENGUE 2026 — esquema de base de datos (Supabase / Postgres)
-- Pegar entero en Supabase → SQL Editor → Run. Se puede correr de nuevo:
-- borra y recrea todo (¡incluye los datos!).
-- =====================================================================

drop table if exists score_log cascade;
drop table if exists buzzes cascade;
drop table if exists bets cascade;
drop table if exists answers cascade;
drop table if exists game_state cascade;
drop table if exists questions cascade;
drop table if exists rounds cascade;
drop table if exists players cascade;
drop table if exists team_tokens cascade;
drop table if exists teams cascade;

-- ---------- Equipos ----------
create table teams (
  id          int primary key,
  name        text not null,
  color       text not null,
  score       int  not null default 0,
  updated_at  timestamptz not null default now()
);

-- Token secreto de cada equipo (va en el QR del capitán). Nunca es público.
create table team_tokens (
  team_id int primary key references teams(id) on delete cascade,
  token   text not null unique
);

-- ---------- Participantes ----------
-- category: FU fundador · HH hincha histórico · HN hincha nuevo
--           FE femenino · JN jugador nuevo · JT jugador con trayectoria
create table players (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  category    text not null default 'HN',
  team_id     int references teams(id) on delete set null,
  is_captain  boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------- Rondas ----------
create table rounds (
  id          int primary key,
  title       text not null,
  description text not null default ''
);

-- ---------- Preguntas ----------
-- type:
--   mc          opción múltiple (corrección automática, más rápido = más puntos)
--   video_cut   video que se corta + opción múltiple; al revelar sigue el video
--   order       ordenar ítems (se cargan EN EL ORDEN CORRECTO, el juego los mezcla)
--   written     al frente: cada equipo escribe su respuesta en el celular (corrige el conductor)
--   verbal      respuesta en voz alta, sin celular (corrige el conductor)
--   acting      actuación/mímica: consigna secreta solo en el celular del equipo
--   buzzer      pulsador: el primero que aprieta responde
--   team_prompts una consigna distinta y al azar para cada equipo (corrige el conductor)
-- options: [{ "text": "...", "image": "url opcional" }]
--   (en team_prompts y acting son las consignas posibles)
-- correct: índice de la opción correcta (mc / video_cut)
create table questions (
  id           uuid primary key default gen_random_uuid(),
  round_id     int not null references rounds(id) on delete cascade,
  position     int not null default 0,
  type         text not null default 'mc',
  prompt       text not null default '',
  answer_text  text not null default '',      -- respuesta para el conductor / revelación
  options      jsonb not null default '[]',
  correct      int,
  media_url    text,
  media_type   text,                           -- image | audio | video
  video_cut_at numeric,                        -- segundo donde se corta (video_cut)
  time_limit   int not null default 20,
  points       int not null default 1000,
  is_double    boolean not null default false,
  is_bet       boolean not null default false, -- final: se apuesta antes de ver la consigna
  host_notes   text not null default '',       -- notas solo para el conductor
  created_at   timestamptz not null default now()
);
create index on questions(round_id, position);

-- ---------- Estado del juego (una sola fila) ----------
-- screen: cover | join | teams | round_intro | question | ranking | podium
-- phase:  idle | betting | ready | open | closed | revealed
create table game_state (
  id            int primary key default 1 check (id = 1),
  screen        text not null default 'cover',
  round_id      int,
  question_id   uuid,
  phase         text not null default 'idle',
  q             jsonb,          -- versión pública de la pregunta actual (sin la correcta)
  started_at    timestamptz,    -- cuándo arrancó el cronómetro
  duration      int,            -- segundos
  paused_left   numeric,        -- si está en pausa, segundos que quedaban
  answered      jsonb not null default '[]',  -- ids de equipos que ya respondieron
  bet_teams     jsonb not null default '[]',  -- ids de equipos que ya apostaron
  buzz_order    jsonb not null default '[]',  -- [{team, ms}]
  acting_team   int,
  team_prompts  jsonb not null default '{}',  -- { "1": "consigna", ... }
  reveal        jsonb,          -- resultado público al revelar
  rank_prev     jsonb not null default '{}',  -- posiciones anteriores { "teamId": pos }
  updated_at    timestamptz not null default now()
);

-- ---------- Respuestas / apuestas / pulsador ----------
create table answers (
  id            uuid primary key default gen_random_uuid(),
  question_id   uuid not null references questions(id) on delete cascade,
  team_id       int  not null references teams(id) on delete cascade,
  choice        jsonb not null,
  elapsed_ms    int  not null default 0,
  is_correct    boolean,
  points        int,
  created_at    timestamptz not null default now(),
  unique (question_id, team_id)
);

create table bets (
  question_id uuid not null references questions(id) on delete cascade,
  team_id     int  not null references teams(id) on delete cascade,
  amount      int  not null,
  result      int,              -- +amount / -amount cuando se resuelve
  created_at  timestamptz not null default now(),
  primary key (question_id, team_id)
);

create table buzzes (
  question_id uuid not null references questions(id) on delete cascade,
  team_id     int  not null references teams(id) on delete cascade,
  created_at  timestamptz not null default clock_timestamp(),
  primary key (question_id, team_id)
);

-- Historial de cambios de puntaje (para deshacer)
create table score_log (
  id          bigserial primary key,
  team_id     int not null references teams(id) on delete cascade,
  delta       int not null,
  reason      text not null default '',
  question_id uuid,
  undone      boolean not null default false,
  created_at  timestamptz not null default now()
);

-- =====================================================================
-- Funciones atómicas (las llama el servidor con la service role key)
-- =====================================================================

-- Suma puntos a un equipo (nunca baja de 0) y deja registro. Devuelve el delta real.
create or replace function add_score(p_team int, p_delta int, p_reason text, p_question uuid)
returns int language plpgsql as $$
declare v_old int; v_new int;
begin
  select score into v_old from teams where id = p_team for update;
  v_new := greatest(0, v_old + p_delta);
  update teams set score = v_new, updated_at = now() where id = p_team;
  insert into score_log(team_id, delta, reason, question_id) values (p_team, v_new - v_old, p_reason, p_question);
  return v_new - v_old;
end $$;

-- Registra la respuesta de un equipo si la pregunta está abierta.
create or replace function submit_answer(p_question uuid, p_team int, p_choice jsonb)
returns text language plpgsql as $$
declare g game_state; v_elapsed int; v_left numeric;
begin
  select * into g from game_state where id = 1 for update;
  if g.question_id is distinct from p_question or g.phase <> 'open' then return 'closed'; end if;
  if g.paused_left is not null then return 'paused'; end if;
  v_elapsed := greatest(0, (extract(epoch from (clock_timestamp() - g.started_at)) * 1000)::int);
  if g.duration is not null and v_elapsed > g.duration * 1000 + 1500 then return 'late'; end if;
  insert into answers(question_id, team_id, choice, elapsed_ms) values (p_question, p_team, p_choice, v_elapsed)
    on conflict (question_id, team_id) do nothing;
  if not found then return 'duplicate'; end if;
  update game_state set
    answered = (select coalesce(jsonb_agg(team_id order by created_at), '[]') from answers where question_id = p_question),
    updated_at = now()
  where id = 1;
  return 'ok';
end $$;

create or replace function submit_bet(p_question uuid, p_team int, p_amount int)
returns text language plpgsql as $$
declare g game_state;
begin
  select * into g from game_state where id = 1 for update;
  if g.question_id is distinct from p_question or g.phase <> 'betting' then return 'closed'; end if;
  insert into bets(question_id, team_id, amount) values (p_question, p_team, p_amount)
    on conflict (question_id, team_id) do nothing;
  if not found then return 'duplicate'; end if;
  update game_state set
    bet_teams = (select coalesce(jsonb_agg(team_id order by created_at), '[]') from bets where question_id = p_question),
    updated_at = now()
  where id = 1;
  return 'ok';
end $$;

create or replace function submit_buzz(p_question uuid, p_team int)
returns text language plpgsql as $$
declare g game_state;
begin
  select * into g from game_state where id = 1 for update;
  if g.question_id is distinct from p_question or g.phase <> 'open' then return 'closed'; end if;
  insert into buzzes(question_id, team_id) values (p_question, p_team)
    on conflict (question_id, team_id) do nothing;
  if not found then return 'duplicate'; end if;
  update game_state set
    buzz_order = (
      select coalesce(jsonb_agg(jsonb_build_object(
        'team', b.team_id,
        'ms', (extract(epoch from (b.created_at - f.first)) * 1000)::int
      ) order by b.created_at), '[]')
      from buzzes b, (select min(created_at) as first from buzzes where question_id = p_question) f
      where b.question_id = p_question),
    updated_at = now()
  where id = 1;
  return 'ok';
end $$;

-- Las funciones solo las puede llamar el servidor (service role)
revoke execute on function add_score(int, int, text, uuid) from public, anon, authenticated;
revoke execute on function submit_answer(uuid, int, jsonb) from public, anon, authenticated;
revoke execute on function submit_bet(uuid, int, int) from public, anon, authenticated;
revoke execute on function submit_buzz(uuid, int) from public, anon, authenticated;
grant execute on function add_score(int, int, text, uuid) to service_role;
grant execute on function submit_answer(uuid, int, jsonb) to service_role;
grant execute on function submit_bet(uuid, int, int) to service_role;
grant execute on function submit_buzz(uuid, int) to service_role;

-- =====================================================================
-- Seguridad: el público solo LEE lo necesario. Todo lo que escribe pasa
-- por el servidor (rutas /api) con la service role key.
-- =====================================================================
alter table teams       enable row level security;
alter table team_tokens enable row level security;
alter table players     enable row level security;
alter table rounds      enable row level security;
alter table questions   enable row level security;
alter table game_state  enable row level security;
alter table answers     enable row level security;
alter table bets        enable row level security;
alter table buzzes      enable row level security;
alter table score_log   enable row level security;

create policy "lectura publica" on teams      for select using (true);
create policy "lectura publica" on players    for select using (true);
create policy "lectura publica" on rounds     for select using (true);
create policy "lectura publica" on game_state for select using (true);
-- team_tokens, questions (tienen respuestas correctas), answers, bets, buzzes
-- y score_log NO son públicas.

-- Tiempo real
do $$ begin
  begin alter publication supabase_realtime add table game_state; exception when others then null; end;
  begin alter publication supabase_realtime add table teams; exception when others then null; end;
  begin alter publication supabase_realtime add table players; exception when others then null; end;
end $$;

-- Archivos (fotos, audios, videos): bucket público "media"
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do update set public = true;

insert into game_state(id) values (1);

-- DESAFÍO MERENGUE 2026 — datos iniciales (correr DESPUÉS de schema.sql)
-- Contenido del resumen del club. Lo marcado [COMPLETAR] se carga desde /admin.

insert into teams(id,name,color) values (1,'Corona','#D9B45A'), (2,'Escudo','#F5F3EE'), (3,'Cruz','#E0303F'), (4,'Laurel','#2FC0A0'), (5,'2017','#4D7CF0');
insert into team_tokens(team_id,token) select id, substr(md5(random()::text || id::text), 1, 10) from teams;

insert into rounds(id,title,description) values (1,'¿Cuánto sabemos del Merengue?','Preguntas de historia del club. Algunas se responden al frente: pasa una persona de cada equipo.');
insert into rounds(id,title,description) values (2,'Preguntas rápidas bajo presión','Opción múltiple contra reloj. Contesta el capitán desde el celular: cuanto más rápido, más puntos.');
insert into rounds(id,title,description) values (3,'Merengue en acción','Actuación y mímica. La consigna aparece SOLO en el celular del equipo que actúa. El conductor pone los puntos.');
insert into rounds(id,title,description) values (4,'¿Qué tanto nos conocemos?','Frases típicas y anécdotas. 4 opciones, 15 segundos.');
insert into rounds(id,title,description) values (5,'La gran final','El sobre de la final: ¿arriesgás o asegurás? Antes de ver cada consigna, cada equipo apuesta. Aciertan: suman lo apostado. Fallan: lo pierden.');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (1,1,'written','¿Cuántas copas tiene el Merengue?','[COMPLETAR]','[]'::jsonb,null,45,500,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (1,2,'written','¿Quiénes fueron los 9 fundadores?','Feli, Gordi, Juan, Bebo, Tade, Lolo, Colo, Bicho y Paco','[]'::jsonb,null,60,500,false,false,'Puntos por cantidad de nombres correctos, a criterio del conductor.');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (1,3,'written','¿Quién le dio 10 años de sanción a Leo Samperez y por qué se lo considera un traidor?','Tadeo. Se armó otro cuadro y besó otro escudo.','[]'::jsonb,null,45,500,false,false,'Pasa al frente el integrante MÁS NUEVO de cada equipo.');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (1,4,'written','¿Qué día de abril se jugó el primer amistoso del Real Merengual femenino?','10 de abril. Extra: Lu, Agus, Romi, Lupe, Pati, Manu, Ailen, Vir, Kiara, Vale, Marti, Anni y Anto (atajó el Wancho).','[]'::jsonb,null,45,500,false,false,'Pasa un VARÓN de cada equipo. Puntos extra si nombra a las 13 jugadoras.');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (1,5,'mc','¿Cuántas jugadoras del grupo de WhatsApp del femenino tienen un novio que esté en el grupo del masculino?','4','[{"text": "2"}, {"text": "3"}, {"text": "4"}, {"text": "5"}]'::jsonb,2,20,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,1,'mc','¿Fecha de fundación del Real Merengual FC? (Pista: el mismo día que nació el Tío, unos cuantos años después)','[COMPLETAR]','[{"text": "[COMPLETAR]"}, {"text": "[COMPLETAR]"}, {"text": "[COMPLETAR]"}]'::jsonb,0,15,1000,false,false,'Falta cargar la fecha correcta y dos fechas falsas.');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,2,'mc','¿Cuántos goles hizo Pablo Villar en el Apertura de la Divisional B 2024?','5','[{"text": "3"}, {"text": "5"}, {"text": "7"}]'::jsonb,1,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,3,'mc','¿Cuántos goles oficiales hizo Agus Avverame con el Merengue?','[COMPLETAR]','[{"text": "[COMPLETAR]"}, {"text": "[COMPLETAR]"}, {"text": "[COMPLETAR]"}]'::jsonb,0,15,1000,false,false,'Falta la respuesta ("lo sabemos más cerca de la fecha").');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,4,'mc','¿Contra quién jugaban el día que ganaron una final porque el rival le pegó una piña al juez?','[COMPLETAR]','[{"text": "[COMPLETAR]"}, {"text": "[COMPLETAR]"}, {"text": "[COMPLETAR]"}]'::jsonb,0,15,1000,false,false,'Averiguar el rival.');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,5,'mc','¿En qué posición jugaba Joaco Mato antes de ser golero?','Lateral izquierdo','[{"text": "Lateral izquierdo"}, {"text": "Nueve"}, {"text": "Volante central"}]'::jsonb,0,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,6,'mc','¿Por qué Anto Sacco no pudo ficharse con el Merengue femenino?','La liga no la dejó por estar varias divisionales más arriba','[{"text": "La liga no la dejó por estar varias divisionales más arriba"}, {"text": "No llegó a presentar la ficha a tiempo"}, {"text": "Ya estaba fichada en otro cuadro de la liga"}]'::jsonb,0,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,7,'mc','Sábado 20 de abril de 2024, vs Aston Birra: ¿quién hizo el único gol del Merengue?','Sebadutra','[{"text": "Lolo"}, {"text": "Sebadutra"}, {"text": "Mauri"}]'::jsonb,1,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,8,'mc','Frase típica de Joaquín Santamaría y Juan Todaro dirigiendo al femenino:','"Juego fácil"','[{"text": "\"Tranquilas, tranquilas\""}, {"text": "\"Todas para atrás\""}, {"text": "\"Juego fácil\""}]'::jsonb,2,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,9,'mc','¿Por qué Tadeo abandonó el Merengue por 1 año?','Los de Shangrilá se olvidaron de irlo a buscar a la parada','[{"text": "Se peleó con el Gordi por la titularidad"}, {"text": "Los de Shangrilá se olvidaron de irlo a buscar a la parada"}, {"text": "Se fue a vivir al exterior"}]'::jsonb,1,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,10,'mc','Day y Gabi son esposos y son los papás de Agus, que está de novio con Ailen. Kiara es sobrina de Day y prima de Agus. ¿Qué parentesco tiene Kiara con la suegra de Ailen?','Sobrina (la suegra de Ailen es Day)','[{"text": "Sobrina"}, {"text": "Prima"}, {"text": "Nieta"}]'::jsonb,0,20,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,11,'mc','¿Cuándo nació el July?','4/8/1985','[{"text": "8/4/1985"}, {"text": "4/8/1985"}, {"text": "4/8/1987"}]'::jsonb,1,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,12,'mc','El día que les robaron a caballo… ¿a qué jugador le robaron las llaves del auto y tuvo que esperar que su papá le llevara otro juego?','Al Erdos','[{"text": "Gumy"}, {"text": "Fran"}, {"text": "Erdos"}]'::jsonb,2,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,13,'mc','¿A qué jugadora le sacaron la primera tarjeta amarilla del Real Merengual?','Vir','[{"text": "Sofi"}, {"text": "Vir"}, {"text": "Marti"}, {"text": "Lupe"}]'::jsonb,1,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,14,'mc','¿En qué posición jugaba el Gordi antes de ser DT?','Nueve','[{"text": "Nueve"}, {"text": "Golero"}, {"text": "Lateral derecho"}]'::jsonb,0,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,15,'mc','¿A quién le dicen Chaki Chan?','Anni','[{"text": "Romi"}, {"text": "Nati"}, {"text": "Anni"}, {"text": "Pati"}]'::jsonb,2,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,16,'mc','¿Por qué todos nos enojamos con Mauri en 2025?','Se llevaba a todos los jugadores para el Sur y no era capaz de traer uno para el Merengue','[{"text": "Se llevaba a todos los jugadores para el Sur y no traía ni uno al Merengue"}, {"text": "Faltó a una final por un cumpleaños"}, {"text": "Se olvidó de pagar la cancha"}]'::jsonb,0,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (2,17,'mc','¿Quién es el único merengue al que Fran invitó a su cumpleaños? (sin contar a Marti, Sabri y Colo)','Lolo','[{"text": "Tade"}, {"text": "Gordi"}, {"text": "Lolo"}]'::jsonb,2,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (3,1,'acting','Un integrante tiene que lograr que su equipo adivine un personaje del Merengue sin decir su nombre, su apodo ni palabras.','[COMPLETAR]','[{"text": "[COMPLETAR]"}, {"text": "[COMPLETAR]"}, {"text": "[COMPLETAR]"}, {"text": "[COMPLETAR]"}, {"text": "[COMPLETAR]"}]'::jsonb,null,60,500,false,false,'Cargá un personaje por equipo en las opciones.');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (3,2,'acting','Dos integrantes del equipo representan una situación. Los demás adivinan.','','[{"text": "El árbitro cobró un penal en contra en el último minuto"}, {"text": "El Gordi explica una jugada y nadie entiende nada"}, {"text": "Alguien elude 3 veces en vez de pasarla y erra una chance clarísima"}, {"text": "El Merengue sale campeón"}, {"text": "Echan al Tío de la cancha"}]'::jsonb,null,60,500,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (4,1,'mc','"No sabés lo que mejoró…" ¿Quién lo dice?','Pablo Rey','[{"text": "Gordi"}, {"text": "Pablo Rey"}, {"text": "Tade"}, {"text": "Lolo"}]'::jsonb,1,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (4,2,'mc','¿Por qué Feli Pascual no fue a jugar un partido de fútbol?','Estaba comiendo merenguitos','[{"text": "Se quedó dormido"}, {"text": "Tenía un cumpleaños"}, {"text": "Estaba comiendo merenguitos"}, {"text": "Se le rompieron los championes"}]'::jsonb,2,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (4,3,'mc','¿Quiénes son las dos integrantes del femenino que más preguntaron "¿Hay estación hoy?"','Vir y Nati','[{"text": "Lu y Romi"}, {"text": "Vir y Nati"}, {"text": "Kiara y Agus"}, {"text": "Pati y Lupe"}]'::jsonb,1,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (4,4,'mc','¿Quién siempre dice "Fran, no te pagás una cerveza"?','Tadeo','[{"text": "Lolo"}, {"text": "Gordi"}, {"text": "Colo"}, {"text": "Tadeo"}]'::jsonb,3,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (4,5,'mc','¿A qué juego de caja jugamos en lo del Lolo en la primera juntada del femenino?','Ángeles y demonios','[{"text": "Ángeles y demonios"}, {"text": "Jenga"}, {"text": "Uno"}, {"text": "Dixit"}]'::jsonb,0,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (4,6,'mc','"No puedo, tengo chacras…" ¿Quién lo dice?','Lolo','[{"text": "Bebo"}, {"text": "Lolo"}, {"text": "Bicho"}, {"text": "Juan"}]'::jsonb,1,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (4,7,'mc','"¡FAAAAAAABI!" ¿Quién lo grita?','Joaco Mato','[{"text": "Sebadutra"}, {"text": "Mauri"}, {"text": "Joaco Mato"}, {"text": "Erdos"}]'::jsonb,2,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (4,8,'mc','"¡JUEZ, SE ESTÁN PEGANDO!" ¿Quién lo grita?','Paco','[{"text": "Paco"}, {"text": "Colo"}, {"text": "Feli"}, {"text": "July"}]'::jsonb,0,15,1000,false,false,'');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (5,1,'team_prompts','Calentando motores: cada equipo tiene su propia consigna.','','[{"text": "Nombrá a todos los que tuvieron la remera número 7, de todos los planteles merengues"}, {"text": "Nombrá 5 partidos donde la remera 86 haya hecho goles (masculino o femenino) y quién la tenía puesta"}, {"text": "Nombrá a 6 personas que usaron la cinta de capitán/capitana durante 2026"}, {"text": "Nombrá a 5 jugadores del Merengue masculino que hayan vivido en el exterior 5 meses o más"}, {"text": "Nombrá a 6 hinchas del Merengue que van a ver los partidos pero nunca jugaron en ningún plantel (se los puede describir)"}]'::jsonb,null,90,1000,false,true,'Remera 7: Felipe (primera blanca), Nico primo del Gordi (negra), Gumy (otra blanca), Kiara (femenino). Capitanes 2026: Sebadutra, Lolo, Mauri, Kiara, Day, Agus Avve… Remera 86, exterior e hinchas: [COMPLETAR].');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (5,2,'written','¿Quién es el…? [COMPLETAR]','[COMPLETAR]','[]'::jsonb,null,45,1000,false,true,'Pasa al frente una persona de cada equipo, elegida por los locutores. Ideal con foto.');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (5,3,'order','Ordená cronológicamente estos acontecimientos del club (del más viejo al más nuevo).','','[{"text": "Primer amistoso del femenino"}, {"text": "Debut oficial del femenino en MGC"}, {"text": "Campeones de la Divisional B · Serie 3"}, {"text": "Campeones de la Divisional B · Serie 2"}, {"text": "Campeones de la Divisional A · Serie 2"}, {"text": "Copa de campeones mundialito"}, {"text": "Robo a caballo"}, {"text": "Debut oficial de Mauri Perco"}]'::jsonb,null,120,1000,false,true,'[REVISAR] Cargá los ítems en el ORDEN CORRECTO: el juego los mezcla solo.');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (5,4,'written','¿Quiénes hicieron los goles en el primer partido vs Santa Elena que salió 6-0?','[COMPLETAR]','[]'::jsonb,null,60,1000,false,true,'Los locutores eligen 1 persona del FEMENINO de cada equipo.');
insert into questions(round_id,position,type,prompt,answer_text,options,correct,time_limit,points,is_double,is_bet,host_notes) values (5,5,'buzzer','¿El día del cumple de quién se entregaron las primeras remeras blancas, y cómo fue la situación?','[COMPLETAR]','[]'::jsonb,null,30,1000,false,true,'Pasa 1 de cada cuadro: JM, Juan, Bebo, Colo, Gordi, Bicho o Feli (NO Lolo ni Tadeo). Primero en responder gana.');
