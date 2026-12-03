/**
 * Brněnský hantec — the header's joke language. Keyed by the Czech source
 * text used in the code (see ./index.ts); `{name}` placeholders must survive
 * unchanged. Anything missing here simply shows in Czech.
 */
export const HANTEC: Record<string, string> = {
  // ------------------------------------------------------------ shell & nav
  "Turnaje": "Mače",
  "Jak to funguje": "Jak to frčí",
  "Profil": "Můj ksicht",
  "Přihlásit na jiném zařízení": "Hodit se na jiný kastl",
  "Odhlásit se": "Zdrhnout",
  "Přihlásit se": "Hodit se na plac",
  "Lobby → hodnocení → vyrovnané týmy → finále.": "Plac → známkování borců → férový party → finálka.",

  // -------------------------------------------------------------- home page
  "Vyber si večer a skoč do lobby.": "Vyber si večer a valí na plac.",
  "Nový turnaj": "Novej mač",
  "Zatím tu není žádný turnaj": "Zatím tu žádnej mač nefrčí",
  "Vytvořit turnaj": "Spáchat mač",
  "Vytvoř ho v administraci a hráči se můžou začít přidávat.":
    "Spáchej ho v šéfovně a borci můžou valit na plac.",
  "Než se budeš moct přidat, musí nějaký vytvořit admin.":
    "Než hodíš zadek na plac, musí šéf nějakej mač spáchat.",
  "jsi přihlášený": "seš na placu",
  "Vyhrál {name} — turnaj skončil": "{name} to vyfasoval — konec šichty",
  "{n}/{max} hráčů": "{n}/{max} borců",

  // -------------------------------------------------- phases (dynamic keys)
  "Lobby": "Plac",
  "Sólo kola": "Sólo šichty",
  "Hodnocení": "Známkování",
  "Týmová kola": "Šichty v partě",
  "Sólo finále": "Sólo finálka",
  "Souhrn": "Účet",
  "Čekáme na hráče": "Čeká se, až se borci dovalí",
  "Zapisují se výsledky sólo kol": "Píše se skóre sólo šichet",
  "Hrají se týmová kola": "Frčí šichty v partách",
  "Hraje se sólo finále": "Frčí sólo finálka",
  "Turnaj skončil": "Konec šichty",

  // --------------------------------------------- skill ranks (dynamic keys)
  "Nováček": "Bažant",
  "Začátečník": "Učeň",
  "Průměr": "Šedá myš",
  "Zkušený": "Mazák",
  "Pro": "Hustej borec",
  "Teprve se učím mapy a ovládání.": "Furt čumím, kde je která mapka a co dělá který čudlík.",
  "Něco nahráno, ale přestřelky prohrávám.": "Něco mám najetý, ale v přestřelce dostanu na budku.",
  "Občas vyhraju souboj, občas prohraju.": "Jednou zmáknu, jednou dostanu. Taková normální šichta.",
  "Vím, co dělám, a tahám tým.": "Vím, co dělám, a partu táhnu jak šalina.",
  "Nosím celou lobby. Mířím jako robot.": "Nosím celej plac. Mířím jak mašina.",
  "Bez hodnocení": "Bez známky",

  // ------------------------------------------------- tournament header/tabs
  "Přehled turnaje": "Čučka na mač",
  "Žebříček": "Tabulka borců",
  "Týmy": "Party",
  "Přehled": "Čučka",
  "Fáze turnaje": "Fáze mače",
  "Sólo": "Sólo",
  "Finále": "Finálka",
  "Kolo {n}": "Šichta {n}",
  "Přelosovat týmy": "Zamíchat party",
  "Odehráno": "Odmakáno",
  "Hraje se": "Frčí to",
  "Mapa": "Mapka",
  "Mód": "Styl",
  "Hlasovat →": "Hoď hlas →",
  "Výsledky →": "Skóre →",
  "Klikni na kartu a hlasuj o mapě a pohledu": "Ťukni na kartu a hoď hlas na mapku a ksicht",

  // ------------------------------------------------------------- the lobby
  "ty": "ty",
  "Jsi v lobby": "Seš na placu",
  "Přidej se do lobby": "Valí na plac",
  "Počkej, než se sejdou ostatní. Až admin uzavře registraci, začne hodnocení hráčů.":
    "Hoď si čučku, až se dovalí ostatní. Jak šéf zavře plac, jede se známkování borců.",
  "Přidej se a počkej na ostatní. Registraci uzavírá admin.":
    "Valí na plac a počkej na ostatní. Plac zavírá šéf.",
  "Odejít z lobby": "Zdrhnout z placu",
  "Lobby je plné": "Plac je narvanej",
  "Přidat se do lobby": "Valím na plac",
  "Hráči v lobby": "Borci na placu",
  "Uzavřít registraci": "Zavřít plac",
  "Uzavřít registraci?": "Zavřít plac?",
  "Nikdo další se už nebude moct přidat a {who} v lobby začne hodnotit ostatní. Zpět to jde jen přes administraci.":
    "Už se nikdo další nedovalí a {who} na placu začne známkovat ostatní. Zpátky to jde jen přes šéfovnu.",
  "Zrušit": "Pustit k vodě",
  "Zatím tu nikdo není": "Zatím je tu prázdno jak v šalině ve tři ráno",
  "Pošli ostatním odkaz na tuhle stránku — zaregistrují se jménem a přidají se sami.":
    "Pošli borcům odkaz — hodí tam jméno a dovalí se sami.",

  // -------------------------------------------------------------- the rating
  "hotovo": "hotovka",
  "Ohodnotit hráče {name}": "Oznámkovat borca {name}",
  "Ohodnotil jsi všechny": "Oznámkovals všecky",
  "Ohodnoť ostatní hráče": "Oznámkuj borce",
  "Počkej, než dohodnotí ostatní. Svoje známky můžeš do uzavření ještě měnit.":
    "Počkej, než doznámkujou ostatní. Do konce můžeš známky furt měnit.",
  "U každého hráče vyber 1 až 5 podle toho, jak dobrý podle tebe je. Nikdo nevidí, kdo mu co dal.":
    "Každýmu borcovi hoď 1 až 5 podle toho, jak to podle tebe umí. Nikdo nečučí, kdo mu co dal.",
  "Hotovo z celého lobby": "Hotovka z celýho placu",
  "Všichni dohodnotili — můžete losovat týmy.": "Všeci doznámkovali — jde se míchat party.",
  "Čeká se na {who}.": "Furt se čeká na {who}.",
  "Tvoje hodnocení": "Tvoje známkování",
  "Ukončit hodnocení předčasně": "Utnout známkování dřív",
  "Ukončit hodnocení?": "Utnout známkování?",
  "Všichni jsou hotoví — můžeš rovnou losovat týmy.": "Všeci majó hotovo — můžeš rovnou míchat party.",
  "Zatím dohodnotilo {done} z {total} hráčů. Skill score se spočítá z toho, co je odevzdané — kdo nemá žádné hlasy, počítá se jen podle vlastního hodnocení.":
    "Zatím doznámkovalo {done} z {total} borců. Skil se spočítá z toho, co je odevzdaný — kdo nemá žádný hlasy, jede podle vlastní známky.",
  "Ukončit a losovat": "Utnout a míchat",
  "Nejsi na téhle soupisce, takže nehlasuješ.": "Nejseš na soupisce, takže hlas nehodíš.",
  "Není koho hodnotit": "Není koho známkovat",
  "V lobby zatím nikdo další není.": "Na placu zatím nikdo další není.",

  // -------------------------------------------------------------- team tab
  "Vybráno:": "Vybranej:",
  "Klepni na hráče z jiného týmu.": "Ťukni na borca z jiný party.",
  "Prohodit": "Prohodit",
  "Zrušit výběr": "Pustit výběr k vodě",
  "Stejný tým": "Stejná parta",
  "Hráčů": "Borců",
  "Týmů": "Part",
  "zatím nevylosováno": "zatím nenamícháno",
  "Rozdíl týmů": "Rozdíl part",
  "méně je vyrovnanější": "míň je férovější",
  "uvidíš po losování": "čučneš po míchání",
  "Ohodnotilo": "Oznámkovalo",
  "hráčů dokončilo": "borců má hotovo",
  "Týmy jsou potvrzené": "Party sou zabetonovaný",
  "Pro další kolo potřebuješ nové týmy — nejdřív tyhle odemkni.":
    "Na další šichtu chceš nový party — nejdřív tyhle odbetonuj.",
  "Nikdo s nimi už nehýbe. Pokud je potřeba ještě něco upravit, odemkni je.":
    "S tímhle už nikdo nehne. Jestli chceš něco přeházet, odbetonuj je.",
  "Odemknout k úpravám": "Odbetonovat",
  "Týmová kola finále jsou odehraná": "Šichty v partách sou odmakaný",
  "Zbývá jen sólo rozhodující kolo — tam týmy nejsou potřeba.":
    "Zbejvá jen sólo finálka — tam se party nemíchaj.",
  "Další kolo potřebuje nové {size} týmy": "Další šichta chce nový {size} party",
  "Zkontroluj a potvrď týmy": "Čučni na party a zabetonuj je",
  "Vylosuj {size} týmy": "Namíchej {size} party",
  "Aktuální týmy jsou {size} — další finálové kolo je na {next}. Přelosuj.":
    "Teďka sou party {size} — další šichta je na {next}. Zamíchej znova.",
  "Tyhle týmy už odehrály svoje kolo — každé kolo má vlastní losování, přelosuj pro další.":
    "Tyhle party už svoji šichtu odmakaly — každá šichta má vlastní míchání, zamíchej na další.",
  "Můžeš losovat znovu, prohodit jednotlivé hráče, nebo rozdělení potvrdit.":
    "Můžeš míchat znova, prohodit borce, nebo to celý zabetonovat.",
  "Velikost týmu určuje finálový rozpis sám — hráči se seřadí podle skill score, dvojice se tvoří nejsilnější s nejslabším, trojice snake draftem s dorovnáváním.":
    "Jak velký sou party, určuje rozpis — borci se seřadí podle skilu, dvojky jedou nejhustší s nejslabším, trojky hadem s dorovnáním.",
  "Vylosovat {size}": "Namíchat {size}",
  "Losovat znovu": "Zamíchat znova",
  "Potvrdit týmy": "Zabetonovat party",
  "Smazat týmy": "Vymáznout party",
  "Smazat týmy?": "Vymáznout party?",
  "Zmizí všech {what}. Už zapsané finálové výsledky zůstanou — ty na živém rozdělení týmů nezávisí.":
    "Zmizí všech {what}. Zapsaný skóre zůstane — to na partách nezávisí.",
  "Smazat": "Vymáznout",
  "Zatím dohodnotilo {done} z {total} hráčů. Losovat můžeš i tak — kdo nemá hlasy, počítá se podle vlastního hodnocení.":
    "Zatím doznámkovalo {done} z {total} borců. Míchat můžeš i tak — kdo nemá hlasy, jede podle vlastní známky.",
  "Počet hráčů nevyšel beze zbytku —": "Borci nevyšli na kus —",
  "{team} má jen {who}": "{team} má jen {who}",
  "Zatím žádné týmy": "Zatím žádný party",
  "Klepni výš na losování.": "Ťukni nahoře na míchání.",
  "Jakmile bude hodnocení hotové, týmy vylosuje admin.": "Jak bude známkování hotový, šéf namíchá party.",
  "odehráno": "odmakáno",
  "Klepni na dva hráče z různých týmů a prohoď je.": "Ťukni na dva borce z různejch part a prohoď je.",
  "Týmy se vylosují, až bude kolo na řadě.": "Party se namíchaj, až bude šichta na řadě.",
  "Průměr hodnocení od ostatních hráčů na stupnici 1–5. Dokud tě nikdo neohodnotí, startuješ na neutrální 3.":
    "Průměr známek od ostatních borců od 1 do 5. Dokud tě nikdo neoznámkuje, jedeš na trojce.",
  "Hráč": "Borec",
  "Úroveň": "Level",
  "Od ostatních": "Od borců",
  "Hlasů": "Hlasů",
  "zatím bez údajů": "zatím nic",

  // ------------------------------------------------------------- scoreboard
  "Turnaj dokončen": "Mač je hotovej",
  "Konečné pořadí po odehrání všech kol.": "Konečný pořadí po všech šichtách.",
  "{name} vede": "{name} drtí",
  "bodů": "bodíků",
  "zabití": "sejmutých",
  "Konečná tabulka": "Konečná tabulka borců",
  "Body za umístění ({curve}) plus {kill} za zabití — tým rozdělí body každému členovi stejně.":
    "Bodíky za místo ({curve}) plus {kill} za sejmutí — parta dá každýmu borcovi stejně.",
  "Zatím žádné výsledky": "Zatím žádný skóre",
  "Jak admin zapíše první kolo, objeví se tu žebříček.": "Jak šéf zapíše první šichtu, objeví se tu tabulka borců.",
  "Body": "Bodíky",
  "Zabití": "Sejmutí",
  "Kol": "Šichet",
  "Nejlepší": "Nejlíp",

  // ------------------------------------------------------- Přehled (finals)
  "Konečné pořadí přes všech {what}.": "Konečný pořadí přes všech {what}.",
  "kolo": "šichtu",
  "kola": "šichty",
  "kol": "šichet",
  "Tabulka": "Tabulka",
  "Body za umístění {curve} plus {kill} za každé zabití, sečteno za každého hráče přes všech 5 kol — tým rozdělení body dostane každý jeho člen stejně.":
    "Bodíky za místo {curve} plus {kill} za každý sejmutí, sečtený za každýho borca přes všech 5 šichet — každej z party dostane stejně.",
  "Zatím žádné finálové výsledky": "Zatím žádný skóre z finálky",
  "Zapiš výsledky u kol níže, jak se odehrají.": "Napiš skóre u šichet dole, jak se odmakaj.",
  "Výsledky se objeví, jak je admin zapíše.": "Skóre naskočí, jak ho šéf napíše.",
  "Za umístění": "Za místo",
  "Mapa a pohled se ještě hlasují —": "Na mapku a ksicht se furt hlasuje —",
  "jít hlasovat": "hodit hlas",
  "Zapsáno {done} z {total}.": "Napsáno {done} z {total}.",
  "Potřebuješ týmy po {n} ({size})": "Chceš party po {n} ({size})",
  "Aktuálně vylosované týmy nesedí na formát tohoto kola. Jdi do":
    "Namíchaný party nesedí na tuhle šichtu. Valí do",
  "a vylosuj znovu v odpovídající velikosti.": "a zamíchej znova ve správný velikosti.",
  "Nikdo na soupisce": "Na soupisce nikdo",
  "Poz.": "Místo",
  "Uložit kolo {n}": "Uložit šichtu {n}",
  "{n} zabití": "{n} sejmutých",

  // ----------------------------------------------------------- round popup
  "Načítám kolo…": "Lóduju šichtu…",
  "Hlasuj. Nejvíc hlasů vyhrává, remízu rozhoduje abecední pořadí.":
    "Hoď hlas. Nejvíc hlasů bere, při remíze rozhoduje abeceda.",
  "Odehráno na mapě {map}.": "Odmakáno na mapce {map}.",
  "Hraje se na mapě {map}.": "Frčí se na mapce {map}.",
  "Detail kola →": "Čučka na šichtu →",
  "Hlasovat můžou jen hráči na soupisce tohoto turnaje.": "Hlas házej jen borci ze soupisky.",
  "Hlasovalo pro mapu": "Hlas na mapku hodilo",
  "Všichni hlasovali.": "Všeci hodili hlas.",
  "hráč": "borec",
  "hráči": "borci",
  "hráče": "borce",
  "hráčů": "borců",
  "hlas": "hlas",
  "hlasy": "hlasy",
  "hlasů": "hlasů",
  "Hlasovalo pro pohled": "Hlas na ksicht hodilo",
  "Uzavřít hlasování? Nastaví se možnost s nejvíc hlasy.": "Utnout hlasování? Bere to, co má nejvíc hlasů.",
  "Uzavřít hlasování": "Utnout hlasování",
  "Výsledky": "Skóre",
  "Sólo kolo — každý hraje sám za sebe.": "Sólo šichta — každej maká sám za sebe.",
  "tým": "parta",
  "týmy": "party",
  "týmů": "part",

  // --------------------------------------------------- round vote / results
  "Zvětšit mapu": "Zvětšit mapku",
  "Zvětšit mapu {map}": "Zvětšit mapku {map}",
  "Hlasování — {stage} kolo {n}": "Hlasování — {stage} šichta {n}",
  "Tohle kolo je už kompletně nastavené.": "Tahle šichta je už celá nastavená.",
  "Hlasuj pro mapu a pohled. Nejvíc hlasů vyhrává, remízu rozhoduje abecední pořadí.":
    "Hoď hlas na mapku a ksicht. Nejvíc hlasů bere, při remíze rozhoduje abeceda.",
  "Hlasuj pro mapu. Nejvíc hlasů vyhrává, remízu rozhoduje abecední pořadí.":
    "Hoď hlas na mapku. Nejvíc hlasů bere, při remíze rozhoduje abeceda.",
  "Velikost týmu je daná rozpisem: {format}.": "Velikost party je daná rozpisem: {format}.",
  "Hlasuj pro mapu, kterou chceš hrát.": "Hoď hlas na mapku, kde chceš makat.",
  "Rozhodnuto: {what}": "Je to jasný: {what}",
  "Hlasovalo": "Hlas hodilo",
  "Pohled": "Ksicht",
  "Hlasuj pro FPP, nebo TPP.": "Hoď hlas: FPP, nebo TPP.",
  "Uzavřít hlasování?": "Utnout hlasování?",
  "Nastaví se vítězná možnost (nejvíc hlasů) pro {what}. Dál už se hlasovat nedá.":
    "Nastaví se to, co má nejvíc hlasů, pro {what}. Pak už se hlas hodit nedá.",
  "mapu i pohled": "mapku i ksicht",
  "mapu": "mapku",
  "pohled": "ksicht",
  "Zpět na {stage} kola": "Zpátky na {stage} šichty",
  "← Zpět na finále": "← Zpátky na finálku",
  "Mapa se ještě hlasuje.": "Na mapku se furt hlasuje.",
  "Sestava pro tohle kolo — ještě bez výsledků.": "Sestava na tuhle šichtu — zatím bez skóre.",
  "Mapa a pohled se ještě hlasují.": "Na mapku a ksicht se furt hlasuje.",
  "Celkový žebříček": "Celková tabulka borců",
  "Body za umístění ({curve}) plus {kill} za zabití — přes celý turnaj.":
    "Bodíky za místo ({curve}) plus {kill} za sejmutí — přes celej mač.",

  // ------------------------------------------- toasts (server messages)
  "Registrace už je uzavřená.": "Plac je už zavřenej.",
  "V lobby musí být aspoň dva hráči, než se dá registrace uzavřít.":
    "Na placu musej bejt aspoň dva borci, než se zavře.",
  "Registrace je uzavřená.": "Plac je zavřenej.",
  "Jsi v lobby.": "Seš na placu.",
  "Registrace je uzavřená — o odebrání požádej admina.": "Plac je zavřenej — ať tě vyhodí šéf.",
  "Odešel jsi z lobby.": "Zdrhls z placu.",
  "Neznámá akce.": "Tohle neznám, kámo.",
  "Hodnocení už neběží.": "Známkování už nefrčí.",
  "Hodnocení je uzavřené.": "Známkování je zavřený.",
  "Neplatné hodnocení.": "Tahle známka neplatí.",
  "Sám sebe hodnotit nemůžeš.": "Sám sebe známkovat nemůžeš, borče.",
  "Oba hráči musí být na soupisce.": "Oba borci musej bejt na soupisce.",
  "Mapa už je rozhodnutá.": "Mapka je už jasná.",
  "Neznámá mapa.": "Takovou mapku neznám.",
  "V tomhle kole se pohled nehlasuje.": "V týhle šichtě se na ksicht nehlasuje.",
  "Pohled už je rozhodnutý.": "Ksicht je už jasnej.",
  "Neznámý pohled.": "Takovej ksicht neznám.",
  "Na mapu zatím nikdo nehlasoval.": "Na mapku zatím nikdo hlas nehodil.",
  "Na pohled zatím nikdo nehlasoval.": "Na ksicht zatím nikdo hlas nehodil.",
  "Tohle kolo je už kompletně rozhodnuté.": "Tahle šichta je už celá jasná.",
  "Hlasování uzavřeno — kolo je nastavené.": "Hlasování utnutý — šichta je nastavená.",
  "Týmy jsou potvrzené. Nejdřív je odemkni.": "Party sou zabetonovaný. Nejdřív je odbetonuj.",
  "Na losování jsou potřeba aspoň dva hráči.": "Na míchání chceš aspoň dva borce.",
  "Všechna týmová finálová kola jsou odehraná — zbývá jen sólo kolo.":
    "Všecky šichty v partách sou odmakaný — zbejvá jen sólo.",
  "Vyber dva různé hráče.": "Vyber dva různý borce.",
  "Oba hráči musí být v nějakém týmu.": "Oba borci musej bejt v nějaký partě.",
  "Ti dva už jsou ve stejném týmu.": "Ti dva už sou ve stejný partě.",
  "Hráči prohozeni.": "Borci prohozený.",
  "Nejdřív týmy vylosuj.": "Nejdřív namíchej party.",
  "Týmy potvrzeny.": "Party zabetonovaný.",
  "Týmy odemčeny k úpravám.": "Party odbetonovaný.",
  "Týmy smazány.": "Party vymáznutý.",
  "Neplatný řádek výsledků.": "Tenhle řádek skóre je na nic.",
  "Umístění musí být celé číslo od 1 výš.": "Místo musí bejt celý číslo od 1 nahoru.",
  "Počet zabití musí být 0 nebo víc.": "Sejmutých musí bejt 0 nebo víc.",
};

/**
 * Generated names that can't be listed one by one — the draft names teams
 * "Tým A", "Tým B", …
 */
export const HANTEC_PATTERNS: Array<[RegExp, string]> = [[/^Tým ([A-Z])$/, "Parta $1"]];
