<!-- rutes: /statistics /statistics/events/:eventId -->

# Estadístiques

## Per a què serveix

Esta pantalla respon les preguntes de la tècnica: **cada any som més o menys gent?**, **podem fer esta figura en una actuació?**, **qui ha deixat de vindre?**, **qui ha dirigit què?** i **com ha anat un assaig o una actuació concrets?**. Es mostren sobretot nombres de persones; on hi ha un percentatge (resposta, assistència), ho diu l'etiqueta.

Només la veuen els tècnics i els administradors. Només es llig: l'única cosa que s'hi pot canviar és si una persona està activa o inactiva.

## On és

Pestanya «Estadístiques» de la barra superior. També s'hi arriba des del detall d'un event, amb el botó «Estadístiques» (vegeu [Assajos i actuacions](07-assajos-i-actuacions.md)).

La pantalla té cinc pestanyes: «General», «Figures», «Persones», «Events» i «Direccions».

![La pestanya «General»](img/22-estadistiques-general.png)

## Pas a pas

### Triar què es compta

Cap pestanya té filtres generals: cada gràfic i cada targeta porta els seus propis selectors (temporada i, quan cal, tipus d'event), i sempre compta tota la colla, sense filtre d'etiquetes. L'adreça de la pàgina guarda la pestanya, així que la podeu copiar i compartir.

### Pestanya «General»

Tot el que té a veure amb l'assistència, amb el total, els adults i la xicalla (xicalla = menors de l'edat de majoria de la colla, a dia de hui). De dalt a baix:

- **«Assistents per event».** Cronologia: una barra per event (assaig o actuació) amb les persones que han assistit i dues línies, una per als assajos i una altra per a les actuacions, amb la mitjana dels events anteriors del mateix tipus de la temporada. Passeu el punter per damunt d'una barra per veure la data, els assistents i la mitjana. Useu les fletxes per anar a la temporada anterior o a la següent.
- **Selector «Total · ◀ temporada ▶».** Damunt dels quatre gràfics. Amb una temporada, cada gràfic té una barra per mes; amb «Total», una per temporada. Les fletxes canvien tots els gràfics alhora i no toquen la cronologia.
  - **«Persones diferents que han assistit».** Barra apilada (adults i xicalla), totes amb els colors; l'última només es distingeix per l'etiqueta en negreta. Cada segment mostra el seu número (els massa xicotets no) i el total va a dalt. Passeu el punter per damunt d'una barra (o toqueu-la) per veure adults, xicalla, total, entrades i eixides. Davall de cada barra, **+entrades** (han vingut per primera vegada a la colla) i **−sortides** (van vindre el període anterior i en este no). Al final, «Creixement net» diu quantes persones més (o menys) hi ha respecte de l'anterior.
  - **«Mitjana per assaig i actuació».** Mitjana de persones per assaig i per actuació.
  - **«% de resposta».** Percentatge de les persones que podien respondre que han respost als events. Compten les persones **actives** que ja hi eren el dia de l'event, i les inactives només als events on van fer alguna cosa (així una baixa no afecta els events posteriors). Una resposta és «Vaig», «No vaig» o «He assistit» contestat per la mateixa persona; l'assistència marcada en passar llista no compta. Atenció: no hi ha cap criteri automàtic que diga qui és actiu. Si a la llista hi ha persones que fa temps que no vénen però no s'han marcat com a inactives, comptaran com a «sense resposta» a tots els events i el percentatge baixarà. Marcar-les com a inactives (pestanya «Persones», acció «Marcar com a inactiva») el deixa més ajustat.
  - **«Gènere».** Una sola barra apilada per mes (o per temporada, amb «Total») amb les persones diferents que han assistit, repartides per gènere —dones, homes, altres i «no informat»— i el total a dalt. Totes les barres porten els colors i el número de cada gènere (els segments massa xicotets no el mostren); passeu el punter per damunt d'una barra, o toqueu-la, per veure'n les xifres. Els colors són propis (dones en lila, homes en blau, altres en gris fosc), distints dels d'assajos, actuacions, adults i xicalla. «No informat» (en gris clar) sempre es dibuixa: són les persones sense gènere a la fitxa. Les altres només apareixen si hi ha alguna persona. Si la meitat o més d'una barra és «no informat», davall del gràfic ix l'avís d'ompliu el gènere a la fitxa de la persona (Persones → fitxa → camp «Gènere»), perquè les dades siguen fiables.

  L'icona «i» de cada gràfic explica què mostra.

- **Rànquings.** Dues targetes, cadascuna amb el seu selector «Total · ◀ temporada ▶» (comença per la temporada actual), un cercador i les 10 primeres files; «Veure'n més» n'afig 10 més. Cercar o canviar de pestanya o de temporada torna a començar la llista. Respecten el filtre d'etiquetes.
  - **«Persones amb més assistències»**: qui ha assistit més vegades (si hi ha empat, passa davant qui ha vingut més recentment).
  - **«Figures més fetes»**, amb dos nivells de pestanyes. El primer tria el tipus d'event: «Tots» (tots dos tipus junts), «Assajos» o «Actuacions». El segon tria l'alçada: «Totes les alçades», «3 pisos», «4 pisos» o «5 pisos». Es poden combinar com es vulga, per exemple les figures de 4 pisos fetes només en actuacions. Canviar de pestanya, en qualsevol dels dos nivells, torna a començar la llista. Una vegada és una figura posada en un segment amb algun lloc de tronc o pinya ocupat per algú que va vindre, i l'alçada és el nombre de pisos del tronc de la figura (la base compta com a pis). Esta targeta ignora el filtre de tipus de la barra. Amb un filtre d'etiquetes, només compten els llocs de les persones amb l'etiqueta, de manera que els números queden per baix.

### Pestanya «Figures»

![La pestanya «Figures»](img/22-estadistiques-figures.png)

La pestanya té dues vistes.

**Vista general**

Cada bloc porta els seus propis selectors: la temporada (◀ ▶) i el tipus («Tots», «Assajos», «Actuacions»).

- **«Figures per event»**: una barra per cada event de la temporada, amb les figures diferents que s'hi van fer. La línia és la mitjana acumulada dels events anteriors del mateix tipus. Passeu el punter per damunt d'una barra per veure la data i les xifres.
- Tres targetes: **figures per assaig**, **figures per actuació** (mitjana dels events del període; un event sense cap figura compta 0) i **figures diferents** que s'han treballat.
- **«Figures treballades»**: les figures que s'han fet, en targetes, ordenades per vegades. Ací, a més de la temporada, podeu triar «Total» per veure tot l'historial. La barra es parteix en assajos i actuacions. Cada figura diu l'última data i quantes persones diferents l'han feta. Podeu buscar-la pel nom. Un clic en una targeta obri el detall.

**Detall d'una figura**

- «← Totes les figures» torna a la vista general.
- A dalt, els selectors de temporada («Total» inclòs) i de tipus; comencen amb els que teníeu a la llista. Tot el detall els segueix.
- Una línia compacta amb les xifres: vegades en assaig, vegades en actuació, persones diferents i última vegada.
- **«Vegades per event»**: gràfic de línies amb les vegades que es va fer la figura en cada event. Els assajos són punts rodons i les actuacions rombes. Cliqueu un punt per veure eixe event.
- Davall el gràfic, el requadre de l'event triat (per defecte, el més recent): data, etiqueta d'assaig o actuació i un enllaç a les estadístiques de l'event. Si la figura es va fer més d'una vegada eixe dia, cada vegada té el seu requadre, amb el nom del segment.
- En cada requadre, qui ho va fer, agrupat en **Pinya** (mans, laterals, vents...), **Tronc** (Base, Pis 1...) i **Direcció** (Figura, Xicalla, Pinya). Les direccions porten el mateix color que al llenç. Les persones inactives ixen atenuades i amb l'etiqueta «inactiva».
- «Veure la figura» obri la pinya i el tronc tal com van quedar eixe dia, amb els botons «Figura», «Pinya» i «Tronc».

L'adreça de la pàgina guarda la figura oberta: podeu copiar-la per compartir-la o recarregar la pàgina i tornareu al mateix detall (amb els selectors per defecte). Si la figura no s'ha fet en el període triat, ho diu i podeu canviar-lo o tornar a «← Totes les figures».

### Pestanya «Persones»

![La pestanya «Persones»](img/22-estadistiques-persones.png)

A dalt hi ha tres targetes:

- **«Persones»**: quantes han assistit almenys una vegada, amb el repartiment entre adults i xicalla.
- **«Gènere»**: quantes d'eixes persones són homes (H), dones (D), altres i «no informat» (n.i., les que no tenen el gènere a la fitxa). Si més de la meitat no el tenen, ho diu davall: en eixe cas el repartiment diu poc.
- **«Possibles baixes»**: quantes persones han arribat al llindar de la **ratxa** (vegeu «Què vol dir cada cosa», més avall). Un clic en la targeta deixa a la llista només eixes persones; un altre clic torna a la llista sencera.

Les dos primeres targetes segueixen la temporada i el tipus triats a la llista. «Possibles baixes» **no depén de la temporada ni del tipus**: compta totes les persones actives (no les provisionals) que arriben al llindar a dia de hui.

Damunt de la llista:

- El selector **«Total · ◀ temporada ▶»** (comença per la temporada actual) i les pestanyes **«Tots», «Assajos», «Actuacions»**.
- El botó **«Possibles baixes (N)»**, que fa el mateix que la targeta. Amb el filtre posat, la llista s'ordena per ratxa, les més llargues primer.
- La casella **«Mostra inactives»**.
- El cercador per àlies.

Cada fila té:

- **«Assist.»**, **«Assaj.»** i **«Actuac.»**: events assistits en el període triat, i quants d'ells són assajos i quantes actuacions.
- **«Últimes assistències»**: un punt per cada un dels últims events (del més antic al més recent). Verd, ha vingut; roig, no ha vingut (sense resposta o havia dit «Vaig»); gris, ha avisat que no venia. Un quadrat és un assaig i un cercle amb una «A», una actuació. Passeu el punter per damunt d'un punt per a veure'n la data. Si la ratxa arriba al llindar de la colla, els punts tenen el fons roig.
- **«Accions»**: «Perfil» obri la fitxa de la persona. «Marcar inactiva» només ix quan la ratxa arriba al llindar, i «Activar» en les persones inactives.

Per a ordenar, feu clic a la capçalera d'una columna:

- «Assist.» i «Últimes assistències» ordenen primer de més a menys: el primer clic en «Últimes assistències» posa dalt les ratxes més llargues.
- «Persona» ordena primer per ordre alfabètic.
- Un altre clic inverteix l'ordre; el tercer torna a l'ordre per defecte (més assistències primer o, amb «Possibles baixes», ratxa).

Les persones inactives no ixen. Amb la casella «Mostra inactives» ixen, atenuades i amb l'etiqueta «inactiva» (en pantalles estretes, amb «(inactiva)» darrere de l'àlies), si han participat en el període.

#### Detall d'una persona

En fer clic en una persona, el detall ocupa tota l'amplada. «← Persones» torna a la llista.

![El detall d'una persona](img/22-estadistiques-persona.png)

**A dalt**, l'àlies, la insígnia «Activa» o «Inactiva» i la ratxa comparada amb el llindar (per exemple, «Ratxa: 6/5 assajos · 1/2 actuacions»), en roig si la persona és una possible baixa.

**«Cronologia».** Té els seus selectors de temporada (◀ ▶, sense «Total») i de tipus. Hi ha una columna per event, del més antic al més recent. L'altura de la barra és el nombre de figures en què la persona va ocupar un lloc de tronc o de pinya; blau, un assaig, i taronja, una actuació. Si no hi ha barra, la marca de baix diu per què:

- un punt: va vindre, però sense lloc a tronc ni pinya (per exemple, només va dirigir);
- un cercle buit: no va vindre ni va respondre;
- una creu roja: va dir «Vaig» i no va vindre;
- una ratlla: va avisar que no venia.

Una ★ marca els events amb alguna estrena. Damunt del gràfic ix el total del període, per exemple «Assajos 30/36 · Actuacions 5/6 · 83%».

Cliqueu una columna per a veure davall la data, el tipus, què va passar i, si va vindre, les seues posicions (figura · posició). Un clic en una posició obri la figura tal com va quedar.

**«Posicions i progressió».**

![Les posicions i la progressió d'una persona](img/22-estadistiques-persona-posicions.png)

A dalt, les posicions que més ha ocupat, sumant totes les figures, amb les vegades: segueixen la temporada i les pestanyes «Tot», «Pinya» i «Tronc» triades per a la graella. Davall, una graella amb les figures (les més fetes primer) i una fila per posició. Les columnes són els mesos de la temporada, i cada marca és una vegada: ● assaig, ◆ actuació i ★ estrena. Un clic en una marca obri la figura. Amb «Total», les columnes són les temporades i cada casella diu quantes vegades, amb ★ si hi ha l'estrena.

La graella té el seu propi selector «Total · ◀ temporada ▶» i les pestanyes «Tot», «Pinya» i «Tronc» (la base compta com a tronc). En el mòbil, llisqueu cap als costats: la columna de les posicions queda fixa.

Les direccions no ixen en este detall: les trobareu a la pestanya «Direccions».

### Marcar una persona com a activa o inactiva

Al detall d'una persona hi ha la insígnia «Activa» o «Inactiva» i dos botons:

- «Obre la fitxa» obri la fitxa de la persona ([Persones](03-persones.md)).
- «Marcar com a inactiva» (o «Marcar com a activa») demana confirmació abans de fer res. A la llista, «Marcar inactiva» i «Activar» fan el mateix.

![La confirmació de «Marcar com a inactiva»](img/22-estadistiques-inactiva.png)

En confirmar-ho, ix un avís com «Pere és inactiva.» i la llista s'actualitza. Una persona inactiva:

- ja no s'ofereix per a assignar-la a les figures;
- ja no ix a les llistes d'estadístiques;
- manté tot el seu historial. Els seus llocs continuen comptant a «Figures»; a «Direccions» ixen amb «Mostra inactius».

Es pot tornar a activar des d'ací o des de la seua fitxa.

### Pestanya «Events»

![La pestanya «Events»](img/22-estadistiques-events.png)

A dalt, quatre xifres: «Events fets», «Mitjana d'assistents», «Mitjana dels últims 5 assajos» i «Mitjana de figures per event». Seguixen els selectors de la llista.

Després, la **cronologia**: una barra per event, en ordre de data, amb els assistents (assajos i actuacions amb colors diferents), i una línia amb la mitjana dels 5 events anteriors del mateix tipus. En passar el punter per una barra, apareixen la data, els assistents, la mitjana i les figures. Té el seu selector de temporada (◀ ▶, sense «Total») i «Tots», «Assajos» o «Actuacions».

Més avall, la llista **«Events del període»**, el més recent primer, amb els assistents, la mitjana amb la diferència i quantes figures s'hi van fer. També té els seus selectors: temporada (o «Total») i tipus d'event. Feu clic en un event per a obrir-ne les estadístiques.

### Estadístiques d'un event

![Les estadístiques d'un assaig](img/22-estadistiques-event.png)

S'hi arriba des de la pestanya «Events» o amb el botó «Estadístiques» del detall de l'event. «← Estadístiques · Events» torna a la llista, i «Detall de l'event» obri el detall.

La targeta de dalt ho reunix tot: data, tipus, nom de l'event i el botó «Detall de l'event».

Per a un event **passat**:

- A la targeta de dalt: quantes persones han vingut, quantes figures diferents s'hi han treballat i la comparació amb la mitjana dels events anteriors del mateix tipus (fins a 5). També diu quantes persones van avisar que no venien.
- **«Rondes».** Una fila per segment, en l'ordre de l'event, amb el nom del segment (o «Ronda 1», «Ronda 2»… si no en té) i les figures que s'hi van fer. Feu clic en una figura per a veure-la amb el tronc i la pinya tal com es va fer. Si una figura es repetix en la mateixa ronda, va numerada.
- **«Primeres vegades».** Només en les actuacions: qui ha fet una posició per primera vegada en actuació (★). Hi ha una fila per persona, amb totes les seues estrenes, i cadascuna diu si ja l'havia feta en assaig («ja ho havia fet en assaig») o no («sense assaig previ»). Es pot triar entre «Totes», «Troncs» (per defecte; inclou les bases) i «Pinyes». Al tronc, cada pis és una posició diferent, i la llista ho indica. En els assajos, este bloc no apareix.

![Les rondes d'un event](img/22-estadistiques-event-figures.png)

Per a un event **d'hui o futur**, només hi ha la targeta de dalt, amb les respostes («Vindran», «No vindran» i «Sense resposta») i la mitjana dels events anteriors com a referència. La resta de blocs apareixen quan ha passat l'event.

### Pestanya «Direccions»

![La pestanya «Direccions»](img/22-estadistiques-direccions.png)

Servix per a preparar un assaig: diu **qui ha dirigit què i quan va ser l'última vegada**. És una graella amb els tècnics a les columnes (primer qui més ha dirigit).

Dalt de la graella es tria:

- **Període.** Una temporada (per defecte, l'actual) o «Total».
- **Direcció.** «Xicalla» (per defecte), «Figura» o «Pinya».
- **Files.** «Per infant» (només a «Xicalla»), «Per figura» o «Per event».
- **«Cerca...»** filtra les files per nom (no ix a «Per event»).
- **«Mostra inactius»** ensenya també els tècnics i els infants inactius.

Com es llig:

- **«Per infant».** Qui porta cada xiqueta o xiquet. L'infant dirigit és qui ocupa el pis més alt del tronc de la figura. Si eixe lloc està buit, la figura no ix en esta vista.
- **«Per figura».** Qui ha dirigit cada figura.
- **«Per event».** Quantes figures va dirigir cada tècnic cada dia, per a veure si les direccions es repartixen.

Cada casella diu quantes vegades (**cada figura dirigida compta**: tres pinets el mateix dia són 3) i, menys a «Per event», la data de l'última; com més intens és el color, més recent és. Si en una figura hi ha dos tècnics o dos infants, compten totes les parelles.

Feu clic en una casella per a veure, event per event, les figures i els infants. La data porta a les estadístiques de l'event.

Només compten els events passats i les persones que hi van assistir.

## Què vol dir cada cosa

- **Event que compta.** L'event ha de tindre marcada la casella de comptar per a estadístiques i ser anterior a hui. L'event d'hui encara no té l'assistència tancada.
- **Ratxa.** Comptant cap arrere des de l'últim event, quants assajos i quantes actuacions seguits la persona no ha vingut **ni ha respost**. Qualsevol resposta trenca la ratxa, tant un «No vaig» com un «Vaig», encara que després no vinga: qui respon continua actiu. Només es compten els events posteriors a l'alta de la persona.
  - La ratxa mira **tot l'historial i els dos tipus d'event**, sempre a dia de hui. No canvia amb la temporada ni amb el tipus triats. Els punts de «Últimes assistències» són sempre els últims events, també independents del període.
- **Llindar (possible baixa).** Una persona passa el llindar si arriba a tants assajos **o** a tantes actuacions seguits. Per defecte, 5 assajos o 2 actuacions. «Possibles baixes» són les persones actives que hi arriben; les provisionals no hi compten. Un administrador el pot canviar a [Configuració de la colla](21-configuracio-colla.md), targeta «Possibles baixes».
- **Entrades i sortides.** Una entrada és una persona la primera assistència de la qual a la colla cau en el període. Una sortida és una persona que va vindre en el període anterior i en este no.
- **Estrena (primera vegada en actuació).** La primera actuació registrada a la qual una persona va vindre i va fer una posició d'una figura, mirant tot l'historial: una posició feta en una temporada anterior no compta com a primera vegada. La posició depén de la figura, de si és de pinya o de tronc, del tipus de posició i, al tronc, del pis: fer de segona al pis 1 i al pis 2 són dos estrenes.

## Si sou de pinyes

- A «Figures», obriu una figura: la cronologia diu, data per data, qui va fer cada lloc de la pinya.

## Si sou de troncs o xicalla

- A «Figures», obriu una figura: cada data diu qui va fer cada pis del tronc (Base, Pis 1...) i la xicalla. Amb el tipus «Actuacions», només compten les actuacions.
- «Primeres vegades» d'una actuació diu qui ha estrenat posició i si l'havia assajada abans.

## Compte amb

- **Les persones inactives no ixen a les llistes per defecte**, però els seus llocs sí que compten a «Figures»: hi van ser. A «Direccions» ixen amb «Mostra inactius».
- **Una persona nova no figura com a absent** en els events anteriors a la seua alta.
- **«Marcar inactiva» es pot desfer**, però mentrestant la persona no s'ofereix per a les figures.
- **Si no hi ha cap event que compte** (a l'inici de temporada, per exemple), les pestanyes diuen que no hi ha dades.

## Relacionat

- [Persones](03-persones.md)
- [Etiquetes](04-etiquetes.md)
- [Assajos i actuacions](07-assajos-i-actuacions.md)
- [Participació](17-participacio.md)
- [Plantilles](08-plantilles.md)
- [Configuració de la colla](21-configuracio-colla.md)
