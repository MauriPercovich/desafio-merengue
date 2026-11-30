# Genera supabase/seed.sql con el contenido del resumen del club.
import json
C="[COMPLETAR]"
def q(t,prompt,answer="",opts=None,correct=None,time=20,points=1000,double=False,bet=False,notes=""):
    return dict(type=t,prompt=prompt,answer_text=answer,options=[{"text":o} for o in (opts or [])],correct=correct,time_limit=time,points=points,is_double=double,is_bet=bet,host_notes=notes)
rounds=[
 (1,"¿Cuánto sabemos del Merengue?","Preguntas de historia del club. Algunas se responden al frente: pasa una persona de cada equipo.",[
  q("written","¿Cuántas copas tiene el Merengue?",C,time=45,points=500),
  q("written","¿Quiénes fueron los 9 fundadores?","Feli, Gordi, Juan, Bebo, Tade, Lolo, Colo, Bicho y Paco",time=60,points=500,notes="Puntos por cantidad de nombres correctos, a criterio del conductor."),
  q("written","¿Quién le dio 10 años de sanción a Leo Samperez y por qué se lo considera un traidor?","Tadeo. Se armó otro cuadro y besó otro escudo.",time=45,points=500,notes="Pasa al frente el integrante MÁS NUEVO de cada equipo."),
  q("written","¿Qué día de abril se jugó el primer amistoso del Real Merengual femenino?","10 de abril. Extra: Lu, Agus, Romi, Lupe, Pati, Manu, Ailen, Vir, Kiara, Vale, Marti, Anni y Anto (atajó el Wancho).",time=45,points=500,notes="Pasa un VARÓN de cada equipo. Puntos extra si nombra a las 13 jugadoras."),
  q("mc","¿Cuántas jugadoras del grupo de WhatsApp del femenino tienen un novio que esté en el grupo del masculino?","4",["2","3","4","5"],2,time=20),
 ]),
 (2,"Preguntas rápidas bajo presión","Opción múltiple contra reloj. Contesta el capitán desde el celular: cuanto más rápido, más puntos.",[
  q("mc","¿Fecha de fundación del Real Merengual FC? (Pista: el mismo día que nació el Tío, unos cuantos años después)",C,[C,C,C],0,time=15,notes="Falta cargar la fecha correcta y dos fechas falsas."),
  q("mc","¿Cuántos goles hizo Pablo Villar en el Apertura de la Divisional B 2024?","5",["3","5","7"],1,time=15),
  q("mc","¿Cuántos goles oficiales hizo Agus Avverame con el Merengue?",C,[C,C,C],0,time=15,notes="Falta la respuesta (\"lo sabemos más cerca de la fecha\")."),
  q("mc","¿Contra quién jugaban el día que ganaron una final porque el rival le pegó una piña al juez?",C,[C,C,C],0,time=15,notes="Averiguar el rival."),
  q("mc","¿En qué posición jugaba Joaco Mato antes de ser golero?","Lateral izquierdo",["Lateral izquierdo","Nueve","Volante central"],0,time=15),
  q("mc","¿Por qué Anto Sacco no pudo ficharse con el Merengue femenino?","La liga no la dejó por estar varias divisionales más arriba",["La liga no la dejó por estar varias divisionales más arriba","No llegó a presentar la ficha a tiempo","Ya estaba fichada en otro cuadro de la liga"],0,time=15),
  q("mc","Sábado 20 de abril de 2024, vs Aston Birra: ¿quién hizo el único gol del Merengue?","Sebadutra",["Lolo","Sebadutra","Mauri"],1,time=15),
  q("mc","Frase típica de Joaquín Santamaría y Juan Todaro dirigiendo al femenino:","\"Juego fácil\"",["\"Tranquilas, tranquilas\"","\"Todas para atrás\"","\"Juego fácil\""],2,time=15),
  q("mc","¿Por qué Tadeo abandonó el Merengue por 1 año?","Los de Shangrilá se olvidaron de irlo a buscar a la parada",["Se peleó con el Gordi por la titularidad","Los de Shangrilá se olvidaron de irlo a buscar a la parada","Se fue a vivir al exterior"],1,time=15),
  q("mc","Day y Gabi son esposos y son los papás de Agus, que está de novio con Ailen. Kiara es sobrina de Day y prima de Agus. ¿Qué parentesco tiene Kiara con la suegra de Ailen?","Sobrina (la suegra de Ailen es Day)",["Sobrina","Prima","Nieta"],0,time=20),
  q("mc","¿Cuándo nació el July?","4/8/1985",["8/4/1985","4/8/1985","4/8/1987"],1,time=15),
  q("mc","El día que les robaron a caballo… ¿a qué jugador le robaron las llaves del auto y tuvo que esperar que su papá le llevara otro juego?","Al Erdos",["Gumy","Fran","Erdos"],2,time=15),
  q("mc","¿A qué jugadora le sacaron la primera tarjeta amarilla del Real Merengual?","Vir",["Sofi","Vir","Marti","Lupe"],1,time=15),
  q("mc","¿En qué posición jugaba el Gordi antes de ser DT?","Nueve",["Nueve","Golero","Lateral derecho"],0,time=15),
  q("mc","¿A quién le dicen Chaki Chan?","Anni",["Romi","Nati","Anni","Pati"],2,time=15),
  q("mc","¿Por qué todos nos enojamos con Mauri en 2025?","Se llevaba a todos los jugadores para el Sur y no era capaz de traer uno para el Merengue",["Se llevaba a todos los jugadores para el Sur y no traía ni uno al Merengue","Faltó a una final por un cumpleaños","Se olvidó de pagar la cancha"],0,time=15),
  q("mc","¿Quién es el único merengue al que Fran invitó a su cumpleaños? (sin contar a Marti, Sabri y Colo)","Lolo",["Tade","Gordi","Lolo"],2,time=15),
 ]),
 (3,"Merengue en acción","Actuación y mímica. La consigna aparece SOLO en el celular del equipo que actúa. El conductor pone los puntos.",[
  q("acting","Un integrante tiene que lograr que su equipo adivine un personaje del Merengue sin decir su nombre, su apodo ni palabras.",C,[C,C,C,C,C],time=60,points=500,notes="Cargá un personaje por equipo en las opciones."),
  q("acting","Dos integrantes del equipo representan una situación. Los demás adivinan.","",["El árbitro cobró un penal en contra en el último minuto","El Gordi explica una jugada y nadie entiende nada","Alguien elude 3 veces en vez de pasarla y erra una chance clarísima","El Merengue sale campeón","Echan al Tío de la cancha"],time=60,points=500),
 ]),
 (4,"¿Qué tanto nos conocemos?","Frases típicas y anécdotas. 4 opciones, 15 segundos.",[
  q("mc","\"No sabés lo que mejoró…\" ¿Quién lo dice?","Pablo Rey",["Gordi","Pablo Rey","Tade","Lolo"],1,time=15),
  q("mc","¿Por qué Feli Pascual no fue a jugar un partido de fútbol?","Estaba comiendo merenguitos",["Se quedó dormido","Tenía un cumpleaños","Estaba comiendo merenguitos","Se le rompieron los championes"],2,time=15),
  q("mc","¿Quiénes son las dos integrantes del femenino que más preguntaron \"¿Hay estación hoy?\"","Vir y Nati",["Lu y Romi","Vir y Nati","Kiara y Agus","Pati y Lupe"],1,time=15),
  q("mc","¿Quién siempre dice \"Fran, no te pagás una cerveza\"?","Tadeo",["Lolo","Gordi","Colo","Tadeo"],3,time=15),
  q("mc","¿A qué juego de caja jugamos en lo del Lolo en la primera juntada del femenino?","Ángeles y demonios",["Ángeles y demonios","Jenga","Uno","Dixit"],0,time=15),
  q("mc","\"No puedo, tengo chacras…\" ¿Quién lo dice?","Lolo",["Bebo","Lolo","Bicho","Juan"],1,time=15),
  q("mc","\"¡FAAAAAAABI!\" ¿Quién lo grita?","Joaco Mato",["Sebadutra","Mauri","Joaco Mato","Erdos"],2,time=15),
  q("mc","\"¡JUEZ, SE ESTÁN PEGANDO!\" ¿Quién lo grita?","Paco",["Paco","Colo","Feli","July"],0,time=15),
 ]),
 (5,"La gran final","El sobre de la final: ¿arriesgás o asegurás? Antes de ver cada consigna, cada equipo apuesta. Aciertan: suman lo apostado. Fallan: lo pierden.",[
  q("team_prompts","Calentando motores: cada equipo tiene su propia consigna.","",
    ["Nombrá a todos los que tuvieron la remera número 7, de todos los planteles merengues",
     "Nombrá 5 partidos donde la remera 86 haya hecho goles (masculino o femenino) y quién la tenía puesta",
     "Nombrá a 6 personas que usaron la cinta de capitán/capitana durante 2026",
     "Nombrá a 5 jugadores del Merengue masculino que hayan vivido en el exterior 5 meses o más",
     "Nombrá a 6 hinchas del Merengue que van a ver los partidos pero nunca jugaron en ningún plantel (se los puede describir)"],
    time=90,bet=True,notes="Remera 7: Felipe (primera blanca), Nico primo del Gordi (negra), Gumy (otra blanca), Kiara (femenino). Capitanes 2026: Sebadutra, Lolo, Mauri, Kiara, Day, Agus Avve… Remera 86, exterior e hinchas: [COMPLETAR]."),
  q("written","¿Quién es el…? "+C,C,time=45,bet=True,notes="Pasa al frente una persona de cada equipo, elegida por los locutores. Ideal con foto."),
  q("order","Ordená cronológicamente estos acontecimientos del club (del más viejo al más nuevo).","",
    ["Primer amistoso del femenino","Debut oficial del femenino en MGC","Campeones de la Divisional B · Serie 3","Campeones de la Divisional B · Serie 2","Campeones de la Divisional A · Serie 2","Copa de campeones mundialito","Robo a caballo","Debut oficial de Mauri Perco"],
    time=120,bet=True,notes="[REVISAR] Cargá los ítems en el ORDEN CORRECTO: el juego los mezcla solo."),
  q("written","¿Quiénes hicieron los goles en el primer partido vs Santa Elena que salió 6-0?",C,time=60,bet=True,notes="Los locutores eligen 1 persona del FEMENINO de cada equipo."),
  q("buzzer","¿El día del cumple de quién se entregaron las primeras remeras blancas, y cómo fue la situación?",C,time=30,bet=True,notes="Pasa 1 de cada cuadro: JM, Juan, Bebo, Colo, Gordi, Bicho o Feli (NO Lolo ni Tadeo). Primero en responder gana."),
 ]),
]
def lit(v):
    if v is None: return "null"
    if isinstance(v,bool): return "true" if v else "false"
    if isinstance(v,(int,float)): return str(v)
    if isinstance(v,(list,dict)): return "'"+json.dumps(v,ensure_ascii=False).replace("'","''")+"'::jsonb"
    return "'"+str(v).replace("'","''")+"'"
out=["-- DESAFÍO MERENGUE 2026 — datos iniciales (correr DESPUÉS de schema.sql)","-- Contenido del resumen del club. Lo marcado [COMPLETAR] se carga desde /admin.",""]
teams=[(1,"Corona","#D9B45A"),(2,"Escudo","#F5F3EE"),(3,"Cruz","#E0303F"),(4,"Laurel","#2FC0A0"),(5,"2017","#4D7CF0")]
out.append("insert into teams(id,name,color) values "+", ".join(f"({i},{lit(n)},{lit(c)})" for i,n,c in teams)+";")
out.append("insert into team_tokens(team_id,token) select id, substr(md5(random()::text || id::text), 1, 10) from teams;")
out.append("")
for rid,title,desc,qs in rounds:
    out.append(f"insert into rounds(id,title,description) values ({rid},{lit(title)},{lit(desc)});")
for rid,title,desc,qs in rounds:
    for i,x in enumerate(qs):
        cols=["round_id","position","type","prompt","answer_text","options","correct","time_limit","points","is_double","is_bet","host_notes"]
        vals=[rid,i+1,x["type"],x["prompt"],x["answer_text"],x["options"],x["correct"],x["time_limit"],x["points"],x["is_double"],x["is_bet"],x["host_notes"]]
        out.append(f"insert into questions({','.join(cols)}) values ({','.join(lit(v) for v in vals)});")
open("supabase/seed.sql","w").write("\n".join(out)+"\n")
print("preguntas:",sum(len(r[3]) for r in rounds))
