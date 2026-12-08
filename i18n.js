/* AZ Tech Mania — langue de l'interface (FR par défaut / ES). Le PDF reste en espagnol. */
'use strict';
const LANG_KEY = 'heures-lang-v1';
let LANG = (function(){ try { return localStorage.getItem(LANG_KEY) === 'es' ? 'es' : 'fr'; } catch(e){ return 'fr'; } })();
const DAYS_L = { fr: ['Lundi','Mardi','Mercredi','Jeudi','Vendredi'], es: ['Lunes','Martes','Miércoles','Jueves','Viernes'] };
const MONTHS_L = {
  fr: ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'],
  es: ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'] };
const LOCALE_L = { fr: 'fr-CA', es: 'es' };
const TR = { fr: {}, es: {} };
function t(k, ...a){
  let s = TR[LANG][k]; if (s === undefined) s = TR.fr[k]; if (s === undefined) return k;
  if (typeof s === 'function') return s(...a);
  return s.replace(/\{(\d)\}/g, (m, i) => a[i] === undefined ? '' : a[i]);
}
function setLangValue(l){ LANG = l === 'es' ? 'es' : 'fr'; try { localStorage.setItem(LANG_KEY, LANG); } catch(e){} document.documentElement.lang = LANG === 'es' ? 'es' : 'fr-CA'; }
function applyStaticI18n(){
  document.documentElement.lang = LANG === 'es' ? 'es' : 'fr-CA';
  document.title = t('app.title');
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}
const add = (fr, es) => { Object.assign(TR.fr, fr); Object.assign(TR.es, es); };

add({
  'app.title':'AZ Tech Mania — Mes heures',
  'set.title':'Réglages','set.name':'Ton nom (affiché sur le PDF)','set.namePh':'Ton nom','set.over':'Heures supp. après (h)',
  'set.overNote':'Heures supp. = heures au-delà de ce seuil, affichées en rouge.','set.jobs':'Tâches (side jobs)','set.addJob':'＋ Ajouter une tâche','set.resetJobs':'Remettre la liste par défaut',
  'btn.cancel':'Annuler','btn.save':'Enregistrer','btn.close':'Fermer','btn.share':'Partager','btn.download':'Télécharger',
  'week.new':'➕ Nouvelle semaine','week.reset':'↺ Réinitialiser',
  'note.data':'Les données restent sur ce téléphone (dans Safari / l’app ajoutée à l’écran d’accueil).',
  'note.dataApp':'Les données restent sur ce téléphone.',
  'aria.settings':'Réglages','aria.prev':'Semaine précédente','aria.next':'Semaine suivante','aria.week':'Choisir la semaine','aria.faq':'Questions / FAQ','aria.lang':'Changer la langue',
  'pdf.title':'Aperçu du PDF','pdf.btn':'📄 Générer le PDF','pdf.btnFriday':'🎉 Fin de semaine — Générer le PDF','pdf.preparing':'Préparation de l’aperçu…',
  'pdf.unavailable':'Aperçu indisponible — utilise Partager ou Télécharger.','pdf.err':'Erreur PDF : ','pdf.downloaded':'PDF téléchargé ✅','pdf.saved':'PDF enregistré dans Documents ✅',
  'pdf.cantSave':'Impossible d’enregistrer le PDF','pdf.cantShare':'Partage impossible','pdf.shareTitle':'Partager le PDF','pdf.page':'Page ',
  'week.of':(a,b,y)=>`Semaine du ${a} au ${b} ${y}`,'week.to':'au','week.enterName':'Touche ⚙️ pour entrer ton nom',
  'day.today':'Aujourd’hui','day.start':'🕒 Début','day.end':'Fin','day.hours':'⏱ Heures','day.min':'min','day.minus':'moins','day.plus':'plus',
  'sum.title':'Résumé de la semaine','sum.total':'Total heures','sum.over':'Heures supp. (+{0} h)','sum.of':'de {0} h','sum.goal':'Objectif de la semaine',
  'sum.overMsg':'Heures supp. : {0}','sum.reached':'Objectif atteint 🎉','sum.left':'Encore {0}','sum.beyond':'Au-delà de {0} h','sum.done':'{0} h complétées','sum.on':'{0} sur {1}',
  'sum.hit':'{0} h atteintes 🎉',
  'conf.newWeek':'Commencer la semaine du {0} ?\nLa semaine actuelle reste sauvegardée (flèche ‹ pour y revenir).','toast.newWeek':'Nouvelle semaine commencée ✅',
  'conf.reset':'Effacer toutes les heures et quantités de cette semaine ?','toast.reset':'Semaine réinitialisée',
  'job.name':'Nom de la tâche','job.color':'Couleur','job.up':'Monter','job.down':'Descendre','job.del':'Supprimer','job.none':'Aucune tâche.',
  'job.confirmDel':'Retirer « {0} » de la liste ?\n(Les quantités déjà entrées sont gardées si tu la remets.)',
  'job.confirmReset':'Remettre la liste par défaut (Lona, Papers, …, Structures, Installation structures (côtés), Scrap) ?','toast.settings':'Réglages enregistrés ✅',
  'lang.btn':'ES','lang.toast':'Interface en français',
  /* scan */
  'scan.pill':'📷 Scanner (optionnel)','scan.title':'Scanner une fiche de pointage','scan.sub':'Prends une photo de ta fiche, ou ajoute-en une. La lecture se fait sur ton téléphone, sans internet.',
  'scan.take':'📷 Prendre une photo','scan.pick':'🖼️ Ajouter une photo','scan.reading':'Lecture de la photo…','scan.loadingEngine':'Préparation du lecteur…','scan.recognizing':'Lecture du texte…',
  'scan.found':'Heures détectées','scan.foundSub':'Vérifie, corrige au besoin, puis touche « Utiliser ».','scan.use':'Utiliser','scan.cancel':'Annuler',
  'scan.start':'Début','scan.end':'Fin','scan.hoursOf':'{0}','scan.noEnd':'Fin à compléter','scan.none':'Je n’ai trouvé aucune heure sur cette photo 😕',
  'scan.noneSub':'Essaie avec une photo plus nette et bien éclairée, ou entre tes heures à la main.','scan.again':'Réessayer','scan.manual':'Entrer à la main',
  'scan.day':'Jour','scan.weekend':'Fin de semaine — pas dans l’app','scan.otherWeek':'Date hors de la semaine affichée','scan.replace':'Remplace {0}–{1}','scan.noDay':'— Choisir —',
  'scan.error':'La lecture a échoué. Réessaie ou entre tes heures à la main.','scan.filled':'Heures ajoutées ✅','scan.pickDays':'Plusieurs jours trouvés : coche ceux que tu veux remplir.',
  'scan.photo':'Photo','scan.nothingChecked':'Coche au moins une ligne avec un jour.','scan.perm':'Caméra non autorisée. Autorise-la dans les réglages, ou touche « Ajouter une photo ».',
  'scan.main':'📷 Scanner ma fiche de la semaine','scan.mainSub':'Une photo = tous les jours remplis d’un coup','scan.raw':'Lu sur la carte','scan.missingOut':'⚠️ Sortie manquante — complète l’heure de fin','scan.lowConf':'Lecture incertaine — vérifie avec ta carte','scan.weekIs':'Semaine du {0} au {1}','scan.weekSwitch':'L’app ira à cette semaine en touchant « Utiliser ».','scan.otherWeekRow':'Date hors de cette semaine — décochée','scan.odd':'Nombre de tampons impair — vérifie',
  'scan.noneCard':'J’ai reconnu une carte de pointeuse, mais je n’arrive pas à lire les tampons avec certitude. Je préfère ne rien remplir plutôt que d’inscrire de fausses heures : entre-les à la main (ou réessaie avec une photo bien droite, sans reflet).',
  'scan.hint':'Photo droite, texte bien lisible. Écriture à la main non supportée.',
  /* faq */
  'faq.title':'Questions','faq.sub':'Réponses rapides','faq.ph':'Écris ta question…','faq.send':'Envoyer','faq.hello':'Salut ! Touche une question ou écris la tienne. 👇',
  'faq.chip.weather':'🌤️ Quel temps fait-il aujourd’hui ?','faq.chip.wind':'💨 Et le vent ?','faq.chip.scan':'📷 Comment scanner une fiche ?','faq.chip.over':'⏱ Comment marchent les heures supp. ?','faq.chip.pdf':'📄 Comment faire le PDF ?','faq.chip.safety':'🦺 Conseils de sécurité',
  'faq.loading':'Je vérifie la météo…','faq.offline':'Je n’arrive pas à joindre la météo. Vérifie ta connexion internet et réessaie. 📶',
  'faq.place.here':'📍 Ta position','faq.place.def':'📍 Montréal (position par défaut)',
  'faq.now':'Maintenant','faq.feels':'ressenti','faq.today':'Aujourd’hui','faq.min':'min','faq.max':'max','faq.rain':'Chance de pluie','faq.wind':'Vent','faq.gusts':'Rafales','faq.dir':'Direction',
  'faq.windHdr':'💨 Vent aujourd’hui','faq.wxHdr':'🌤️ Météo aujourd’hui','faq.noAlert':'Rien de spécial côté sécurité, mais reste toujours attentif. 👍',
  'faq.unknown':'Je n’ai pas bien compris. 🤔 Essaie un des boutons ci-dessous, ou demande la météo, le vent, le scan, les heures supp. ou le PDF.',
  'faq.scan':'📷 Scanner une fiche :\n1) Sur une journée, touche « 📷 Scanner (optionnel) ».\n2) Choisis « Prendre une photo » ou « Ajouter une photo ».\n3) Vérifie les heures trouvées (tu peux les corriger), puis touche « Utiliser ».\nLe tout se fait sur ton téléphone, même sans internet. La saisie à la main reste toujours possible.',
  'faq.over':'⏱ Les heures de la semaine s’additionnent. Au-delà du seuil (24 h par défaut), le surplus est compté en heures supplémentaires, affichées en rouge. Tu peux changer le seuil dans ⚙️ Réglages.',
  'faq.pdf':'📄 Remplis tes heures, puis touche « Générer le PDF » en bas. Tu vois un aperçu, puis tu peux le Partager ou le Télécharger. Le PDF est en espagnol.',
  'faq.lang':'🌐 Touche le bouton « ES » (ou « FR ») en haut pour changer la langue de l’app. Le PDF reste en espagnol.',
  'faq.data':'💾 Tes heures sont gardées sur ce téléphone. Rien n’est envoyé sur internet, sauf la météo quand tu la demandes.',
  /* alerts */
  'al.title':'Alerte sécurité du jour','al.ok':'J’ai compris','al.close':'Fermer',
  'al.wind':'Beaucoup de vent aujourd’hui : porte bien ton harnais et attache ton équipement.',
  'al.windHigh':'Vents très forts ! Évite de travailler en hauteur et vérifie avec ton superviseur avant de monter.',
  'al.papers':'Beaucoup de vent : si tu poses des papiers aujourd’hui, fais attention, avec la colle ils peuvent s’envoler.',
  'al.papersToday':'Tu as des « Papers » aujourd’hui — ',
  'al.slip':'Surfaces glissantes (pluie, neige ou glace) : marche lentement, vérifie tes appuis et tes échelles.',
  'al.ice':'Risque de glace : les surfaces peuvent être très glissantes. Fais très attention en hauteur.',
  'al.cold':'Froid extrême (ressenti {0} °C) : habille-toi en couches et fais des pauses pour te réchauffer.',
  'al.heat':'Grosse chaleur ({0} °C) : bois de l’eau souvent et fais des pauses à l’ombre.',
  'al.storm':'Orage prévu : arrête tout travail en hauteur et mets-toi à l’abri.',
  'wx.0':'Ciel dégagé','wx.1':'Surtout dégagé','wx.2':'Partiellement nuageux','wx.3':'Couvert','wx.45':'Brouillard','wx.48':'Brouillard givrant',
  'wx.51':'Bruine légère','wx.53':'Bruine','wx.55':'Bruine forte','wx.56':'Bruine verglaçante','wx.57':'Bruine verglaçante forte',
  'wx.61':'Pluie légère','wx.63':'Pluie','wx.65':'Forte pluie','wx.66':'Pluie verglaçante','wx.67':'Forte pluie verglaçante',
  'wx.71':'Neige légère','wx.73':'Neige','wx.75':'Forte neige','wx.77':'Grains de neige','wx.80':'Averses légères','wx.81':'Averses','wx.82':'Fortes averses',
  'wx.85':'Averses de neige','wx.86':'Fortes averses de neige','wx.95':'Orage','wx.96':'Orage avec grêle','wx.99':'Orage avec forte grêle',
  'dir.N':'du nord','dir.NE':'du nord-est','dir.E':'de l’est','dir.SE':'du sud-est','dir.S':'du sud','dir.SW':'du sud-ouest','dir.W':'de l’ouest','dir.NW':'du nord-ouest',
}, {
  'app.title':'AZ Tech Mania — Mis horas',
  'set.title':'Ajustes','set.name':'Tu nombre (aparece en el PDF)','set.namePh':'Tu nombre','set.over':'Horas extra después de (h)',
  'set.overNote':'Horas extra = horas por encima de este límite, en rojo.','set.jobs':'Tareas (side jobs)','set.addJob':'＋ Agregar una tarea','set.resetJobs':'Restablecer la lista por defecto',
  'btn.cancel':'Cancelar','btn.save':'Guardar','btn.close':'Cerrar','btn.share':'Compartir','btn.download':'Descargar',
  'week.new':'➕ Nueva semana','week.reset':'↺ Reiniciar',
  'note.data':'Los datos se quedan en este teléfono (en Safari / la app agregada a la pantalla de inicio).',
  'note.dataApp':'Los datos se quedan en este teléfono.',
  'aria.settings':'Ajustes','aria.prev':'Semana anterior','aria.next':'Semana siguiente','aria.week':'Elegir la semana','aria.faq':'Preguntas / FAQ','aria.lang':'Cambiar el idioma',
  'pdf.title':'Vista previa del PDF','pdf.btn':'📄 Generar el PDF','pdf.btnFriday':'🎉 Fin de semana — Generar el PDF','pdf.preparing':'Preparando la vista previa…',
  'pdf.unavailable':'Vista previa no disponible — usa Compartir o Descargar.','pdf.err':'Error de PDF: ','pdf.downloaded':'PDF descargado ✅','pdf.saved':'PDF guardado en Documentos ✅',
  'pdf.cantSave':'No se pudo guardar el PDF','pdf.cantShare':'No se pudo compartir','pdf.shareTitle':'Compartir el PDF','pdf.page':'Página ',
  'week.of':(a,b,y)=>`Semana del ${a} al ${b} ${y}`,'week.to':'al','week.enterName':'Toca ⚙️ para poner tu nombre',
  'day.today':'Hoy','day.start':'🕒 Inicio','day.end':'Fin','day.hours':'⏱ Horas','day.min':'min','day.minus':'menos','day.plus':'más',
  'sum.title':'Resumen de la semana','sum.total':'Total de horas','sum.over':'Horas extra (+{0} h)','sum.of':'de {0} h','sum.goal':'Meta de la semana',
  'sum.overMsg':'Horas extra: {0}','sum.reached':'¡Meta alcanzada! 🎉','sum.left':'Faltan {0}','sum.beyond':'Por encima de {0} h','sum.done':'{0} h completadas','sum.on':'{0} de {1}',
  'sum.hit':'¡{0} h alcanzadas! 🎉',
  'conf.newWeek':'¿Empezar la semana del {0}?\nLa semana actual queda guardada (flecha ‹ para volver).','toast.newWeek':'Nueva semana iniciada ✅',
  'conf.reset':'¿Borrar todas las horas y cantidades de esta semana?','toast.reset':'Semana reiniciada',
  'job.name':'Nombre de la tarea','job.color':'Color','job.up':'Subir','job.down':'Bajar','job.del':'Eliminar','job.none':'Sin tareas.',
  'job.confirmDel':'¿Quitar « {0} » de la lista?\n(Las cantidades ya anotadas se conservan si la vuelves a agregar.)',
  'job.confirmReset':'¿Restablecer la lista por defecto (Lona, Papers, …, Estructuras, Instalación de estructuras (lados), Scrap)?','toast.settings':'Ajustes guardados ✅',
  'lang.btn':'FR','lang.toast':'Interfaz en español',
  'scan.pill':'📷 Escanear (opcional)','scan.title':'Escanear una hoja de registro','scan.sub':'Toma una foto de tu hoja o sube una. La lectura se hace en tu teléfono, sin internet.',
  'scan.take':'📷 Tomar una foto','scan.pick':'🖼️ Subir una foto','scan.reading':'Leyendo la foto…','scan.loadingEngine':'Preparando el lector…','scan.recognizing':'Leyendo el texto…',
  'scan.found':'Horas detectadas','scan.foundSub':'Revisa, corrige si hace falta y toca « Usar ».','scan.use':'Usar','scan.cancel':'Cancelar',
  'scan.start':'Inicio','scan.end':'Fin','scan.hoursOf':'{0}','scan.noEnd':'Falta la hora de fin','scan.none':'No encontré ninguna hora en esta foto 😕',
  'scan.noneSub':'Prueba con una foto más nítida y bien iluminada, o escribe tus horas a mano.','scan.again':'Reintentar','scan.manual':'Escribir a mano',
  'scan.day':'Día','scan.weekend':'Fin de semana — no está en la app','scan.otherWeek':'Fecha fuera de la semana mostrada','scan.replace':'Reemplaza {0}–{1}','scan.noDay':'— Elegir —',
  'scan.error':'La lectura falló. Reintenta o escribe tus horas a mano.','scan.filled':'Horas agregadas ✅','scan.pickDays':'Se encontraron varios días: marca los que quieras llenar.',
  'scan.photo':'Foto','scan.nothingChecked':'Marca al menos una línea con un día.','scan.perm':'Cámara no autorizada. Actívala en los ajustes, o toca « Subir una foto ».',
  'scan.main':'📷 Escanear mi tarjeta de la semana','scan.mainSub':'Una foto = todos los días rellenados de una vez','scan.raw':'Leído en la tarjeta','scan.missingOut':'⚠️ Salida faltante — completa la hora de fin','scan.lowConf':'Lectura incierta — verifica con tu tarjeta','scan.weekIs':'Semana del {0} al {1}','scan.weekSwitch':'La app irá a esa semana al tocar « Usar ».','scan.otherWeekRow':'Fecha fuera de esta semana — sin marcar','scan.odd':'Número impar de marcas — verifica',
  'scan.noneCard':'Reconocí una tarjeta de reloj, pero no logro leer las marcas con seguridad. Prefiero no rellenar nada antes que poner horas falsas: escríbelas a mano (o reintenta con una foto recta, sin reflejos).',
  'scan.hint':'Foto derecha, texto bien legible. La letra a mano no es compatible.',
  'faq.title':'Preguntas','faq.sub':'Respuestas rápidas','faq.ph':'Escribe tu pregunta…','faq.send':'Enviar','faq.hello':'¡Hola! Toca una pregunta o escribe la tuya. 👇',
  'faq.chip.weather':'🌤️ ¿Qué tiempo hace hoy?','faq.chip.wind':'💨 ¿Y el viento?','faq.chip.scan':'📷 ¿Cómo escanear una hoja?','faq.chip.over':'⏱ ¿Cómo funcionan las horas extra?','faq.chip.pdf':'📄 ¿Cómo hacer el PDF?','faq.chip.safety':'🦺 Consejos de seguridad',
  'faq.loading':'Revisando el clima…','faq.offline':'No puedo conectarme al clima. Revisa tu conexión a internet e inténtalo de nuevo. 📶',
  'faq.place.here':'📍 Tu ubicación','faq.place.def':'📍 Montreal (ubicación por defecto)',
  'faq.now':'Ahora','faq.feels':'sensación','faq.today':'Hoy','faq.min':'mín','faq.max':'máx','faq.rain':'Probabilidad de lluvia','faq.wind':'Viento','faq.gusts':'Ráfagas','faq.dir':'Dirección',
  'faq.windHdr':'💨 Viento hoy','faq.wxHdr':'🌤️ Clima hoy','faq.noAlert':'Nada especial en seguridad, pero mantente siempre atento. 👍',
  'faq.unknown':'No entendí bien. 🤔 Prueba uno de los botones de abajo, o pregunta por el clima, el viento, el escaneo, las horas extra o el PDF.',
  'faq.scan':'📷 Escanear una hoja:\n1) En un día, toca « 📷 Escanear (opcional) ».\n2) Elige « Tomar una foto » o « Subir una foto ».\n3) Revisa las horas encontradas (puedes corregirlas) y toca « Usar ».\nTodo se hace en tu teléfono, incluso sin internet. Escribir a mano siempre es posible.',
  'faq.over':'⏱ Las horas de la semana se suman. Por encima del límite (24 h por defecto), lo que sobra cuenta como horas extra, en rojo. Puedes cambiar el límite en ⚙️ Ajustes.',
  'faq.pdf':'📄 Llena tus horas y toca « Generar el PDF » abajo. Ves una vista previa y puedes Compartirlo o Descargarlo. El PDF está en español.',
  'faq.lang':'🌐 Toca el botón « FR » (o « ES ») arriba para cambiar el idioma de la app. El PDF siempre está en español.',
  'faq.data':'💾 Tus horas se guardan en este teléfono. No se envía nada a internet, salvo el clima cuando lo pides.',
  'al.title':'Alerta de seguridad de hoy','al.ok':'Entendido','al.close':'Cerrar',
  'al.wind':'Mucho viento hoy: usa bien tu arnés y asegura tu equipo.',
  'al.windHigh':'¡Vientos muy fuertes! Evita trabajar en altura y consulta con tu supervisor antes de subir.',
  'al.papers':'Mucho viento: si hoy pones papeles, ten cuidado, con el pegamento pueden volar.',
  'al.papersToday':'Tienes « Papers » hoy — ',
  'al.slip':'Superficies resbalosas (lluvia, nieve o hielo): camina despacio y revisa tus apoyos y escaleras.',
  'al.ice':'Riesgo de hielo: las superficies pueden estar muy resbalosas. Mucho cuidado en altura.',
  'al.cold':'Frío extremo (sensación {0} °C): vístete en capas y haz pausas para entrar en calor.',
  'al.heat':'Mucho calor ({0} °C): toma agua seguido y haz pausas a la sombra.',
  'al.storm':'Tormenta eléctrica prevista: detén todo trabajo en altura y ponte a cubierto.',
  'wx.0':'Despejado','wx.1':'Mayormente despejado','wx.2':'Parcialmente nublado','wx.3':'Nublado','wx.45':'Niebla','wx.48':'Niebla con escarcha',
  'wx.51':'Llovizna ligera','wx.53':'Llovizna','wx.55':'Llovizna fuerte','wx.56':'Llovizna helada','wx.57':'Llovizna helada fuerte',
  'wx.61':'Lluvia ligera','wx.63':'Lluvia','wx.65':'Lluvia fuerte','wx.66':'Lluvia helada','wx.67':'Lluvia helada fuerte',
  'wx.71':'Nevada ligera','wx.73':'Nieve','wx.75':'Nevada fuerte','wx.77':'Granizo fino','wx.80':'Chubascos ligeros','wx.81':'Chubascos','wx.82':'Chubascos fuertes',
  'wx.85':'Chubascos de nieve','wx.86':'Chubascos de nieve fuertes','wx.95':'Tormenta eléctrica','wx.96':'Tormenta con granizo','wx.99':'Tormenta con granizo fuerte',
  'dir.N':'del norte','dir.NE':'del noreste','dir.E':'del este','dir.SE':'del sureste','dir.S':'del sur','dir.SW':'del suroeste','dir.W':'del oeste','dir.NW':'del noroeste',
});
