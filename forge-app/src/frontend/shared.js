import { useEffect, useState } from 'react';
import { invokeRemote, view } from '@forge/bridge';

/** Appel du backend Kairos : le Forge Invocation Token (FIT) est ajoute par la plateforme, le backend verifie sa signature. */
export async function remote(path, { method = 'GET', body } = {}) {
  const res = await invokeRemote({ path: `/api/v1${path}`, method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body } : {}) });
  if (res.status >= 400) throw new Error(res.body?.message ?? `Erreur ${res.status}`);
  return res.body;
}

/** Charge une ressource du backend et expose { loading, data, error, reload }. */
export function useRemote(path) {
  const [state, setState] = useState({ loading: true });
  const load = () => {
    setState({ loading: true });
    remote(path).then((data) => setState({ loading: false, data })).catch((e) => setState({ loading: false, error: e.message }));
  };
  useEffect(load, [path]);
  return { ...state, reload: load };
}

const DICT = {
  en: {
    tabIncidents: 'Emerging incidents', tabRisk: 'Customers at risk', tabHandoff: 'Shift handoff', tabIntegrity: 'Integrity & security', tabComponents: 'Components',
    noIncident: 'No incident forming. Ticket volume is within the normal range.', noRisk: 'No customer shows a high churn risk.',
    tickets6h: 'tickets in 6 h', customers: 'customers', enterprise: 'enterprise', suspectDeploy: 'Suspected deployment', hoursBefore: 'h before',
    risk: 'Churn risk', retry: 'Refresh', unavailable: 'Kairos unavailable', loading: 'Loading',
    created: 'created', resolved: 'resolved', open: 'open', critical: 'To handle first', waiting: 'Customers waiting for a reply', tense: 'Tense customers', nothing: 'Nothing.',
    chainOk: 'Audit log intact', chainBroken: 'AUDIT LOG ALTERED', entries: 'entries verified',
    anchorOk: 'External anchor consistent', anchorBad: 'EXTERNAL ANCHOR MISMATCH', anchorNone: 'No external anchor yet (first check within the hour)',
    anchorHelp: 'Every hour, a hash of the audit log is stored in Atlassian-hosted Forge storage, outside our database. Rewriting history, even with a recomputed chain, is detected.',
    encKey: 'Encryption key', checked: 'Last check',
    bylineTitle: 'Kairos', bylineUsed: 'Used to answer', bylineTickets: 'support requests', last30: 'in the last 30 days', helpful: 'rated helpful', verified: 'Verified', daysAgo: 'days ago',
    needsReview: 'This page is heavily used but may be outdated or unhelpful: review it first.', notTracked: 'This page is not synchronised with Kairos yet (synchronisation runs every hour).', healthy: 'No issue detected.',
    cOpen: 'Open requests', cWeek: 'Created in 7 days', cMonth: 'Created in 30 days', cFrus: 'Average frustration', cDeploys: 'Recent deployments', cNone: 'No request or deployment recorded for this component.',
    cAsk: 'Component name as used in your support requests', cGo: 'Show', videos: 'Customer videos (Loom)', seconds: 's',
    bylineSuggested: 'Suggested for', bylineResolved: 'resolved',
    pAnalysing: 'Analysing', pFrus: 'Frustration', pPrio: 'Suggested priority', pRules: 'rule(s)', pDup: 'Probable duplicate', pSimilar: 'Similar requests already handled',
    pKnow: 'Relevant knowledge', pNoKnow: 'No article covers this topic: probable documentation gap.', pRe: 'Analyse again', sResolved: 'resolved', sOpen: 'open', sPending: 'in progress',
  },
  fr: {
    tabIncidents: 'Incidents émergents', tabRisk: 'Clients à risque', tabHandoff: "Relève d'équipe", tabIntegrity: 'Intégrité et sécurité', tabComponents: 'Composants',
    noIncident: "Aucun incident en formation. Le volume de demandes est normal.", noRisk: "Aucun client n'a un risque de départ élevé.",
    tickets6h: 'demandes en 6 h', customers: 'clients', enterprise: 'entreprise', suspectDeploy: 'Déploiement suspect', hoursBefore: 'h avant',
    risk: 'Risque de départ', retry: 'Actualiser', unavailable: 'Kairos indisponible', loading: 'Chargement',
    created: 'créées', resolved: 'résolues', open: 'ouvertes', critical: 'À traiter en premier', waiting: 'Clients en attente de réponse', tense: 'Clients tendus', nothing: 'Rien.',
    chainOk: "Journal d'audit intact", chainBroken: "JOURNAL D'AUDIT ALTÉRÉ", entries: 'entrées vérifiées',
    anchorOk: 'Ancrage externe cohérent', anchorBad: "ANCRAGE EXTERNE INCOHÉRENT", anchorNone: "Pas encore d'ancrage externe (premier contrôle dans l'heure)",
    anchorHelp: "Chaque heure, l'empreinte du journal d'audit est stockée dans le stockage Forge hébergé par Atlassian, hors de notre base. Réécrire l'historique, même avec une chaîne recalculée, est détecté.",
    encKey: 'Clé de chiffrement', checked: 'Dernier contrôle',
    bylineTitle: 'Kairos', bylineUsed: 'A servi à répondre à', bylineTickets: 'demandes de support', last30: 'sur les 30 derniers jours', helpful: 'jugée utile', verified: 'Vérifiée', daysAgo: 'jours',
    needsReview: "Cette page est très utilisée mais peut être périmée ou peu utile : à relire en priorité.", notTracked: "Cette page n'est pas encore synchronisée avec Kairos (la synchronisation a lieu toutes les heures).", healthy: 'Aucun problème détecté.',
    cOpen: 'Demandes ouvertes', cWeek: 'Créées en 7 jours', cMonth: 'Créées en 30 jours', cFrus: 'Frustration moyenne', cDeploys: 'Déploiements récents', cNone: 'Aucune demande ni déploiement enregistré pour ce composant.',
    cAsk: 'Nom du composant tel qu’utilisé dans vos demandes', cGo: 'Afficher', videos: 'Vidéos du client (Loom)', seconds: 's',
    bylineSuggested: 'Proposée pour', bylineResolved: 'résolues',
    pAnalysing: 'Analyse en cours', pFrus: 'Frustration', pPrio: 'Priorité suggérée', pRules: 'règle(s)', pDup: 'Doublon probable', pSimilar: 'Demandes similaires déjà traitées',
    pKnow: 'Connaissance pertinente', pNoKnow: 'Aucun article ne couvre ce sujet : lacune documentaire probable.', pRe: 'Réanalyser', sResolved: 'résolue', sOpen: 'ouverte', sPending: 'en cours',
  },
  es: {
    tabIncidents: 'Incidentes emergentes', tabRisk: 'Clientes en riesgo', tabHandoff: 'Relevo de turno', tabIntegrity: 'Integridad y seguridad', tabComponents: 'Componentes',
    noIncident: 'Ningún incidente en formación. El volumen de solicitudes es normal.', noRisk: 'Ningún cliente tiene un riesgo alto de abandono.',
    tickets6h: 'solicitudes en 6 h', customers: 'clientes', enterprise: 'empresa', suspectDeploy: 'Despliegue sospechoso', hoursBefore: 'h antes',
    risk: 'Riesgo de abandono', retry: 'Actualizar', unavailable: 'Kairos no disponible', loading: 'Cargando',
    created: 'creadas', resolved: 'resueltas', open: 'abiertas', critical: 'Atender primero', waiting: 'Clientes esperando respuesta', tense: 'Clientes tensos', nothing: 'Nada.',
    chainOk: 'Registro de auditoría íntegro', chainBroken: 'REGISTRO DE AUDITORÍA ALTERADO', entries: 'entradas verificadas',
    anchorOk: 'Anclaje externo coherente', anchorBad: 'ANCLAJE EXTERNO INCOHERENTE', anchorNone: 'Aún sin anclaje externo (primer control en la hora)',
    anchorHelp: 'Cada hora, la huella del registro de auditoría se guarda en el almacenamiento Forge alojado por Atlassian, fuera de nuestra base. Reescribir el historial, incluso con una cadena recalculada, se detecta.',
    encKey: 'Clave de cifrado', checked: 'Último control',
    bylineTitle: 'Kairos', bylineUsed: 'Sirvió para responder', bylineTickets: 'solicitudes de soporte', last30: 'en los últimos 30 días', helpful: 'valorada útil', verified: 'Verificada', daysAgo: 'días',
    needsReview: 'Esta página se usa mucho pero puede estar obsoleta o ser poco útil: revísala primero.', notTracked: 'Esta página aún no está sincronizada con Kairos (la sincronización es cada hora).', healthy: 'Ningún problema detectado.',
    cOpen: 'Solicitudes abiertas', cWeek: 'Creadas en 7 días', cMonth: 'Creadas en 30 días', cFrus: 'Frustración media', cDeploys: 'Despliegues recientes', cNone: 'Ninguna solicitud ni despliegue registrado para este componente.',
    cAsk: 'Nombre del componente como en sus solicitudes', cGo: 'Mostrar', videos: 'Vídeos del cliente (Loom)', seconds: 's',
    bylineSuggested: 'Sugerida para', bylineResolved: 'resueltas',
    pAnalysing: 'Analizando', pFrus: 'Frustración', pPrio: 'Prioridad sugerida', pRules: 'regla(s)', pDup: 'Posible duplicado', pSimilar: 'Solicitudes similares ya atendidas',
    pKnow: 'Conocimiento relevante', pNoKnow: 'Ningún artículo cubre este tema: probable laguna de documentación.', pRe: 'Analizar de nuevo', sResolved: 'resuelta', sOpen: 'abierta', sPending: 'en curso',
  },
};

/** Traduction selon la langue de l'utilisateur dans Atlassian (anglais par defaut). */
export function useT() {
  const [lang, setLang] = useState('en');
  useEffect(() => {
    view.getContext().then((c) => { const l = String(c?.locale ?? 'en').slice(0, 2).toLowerCase(); if (DICT[l]) setLang(l); }).catch(() => {});
  }, []);
  return (k) => DICT[lang][k] ?? DICT.en[k] ?? k;
}

export const pct = (v) => `${Math.round((v ?? 0) * 100)} %`;
export const riskTone = (level) => (level === 'high' ? 'removed' : level === 'medium' ? 'inprogress' : 'success');
