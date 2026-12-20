import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Box, Button, Heading, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Text, useProductContext } from '@forge/react';
import { invokeRemote, requestJira } from '@forge/bridge';
import { pct, useT } from './shared';

const adfToText = (n) => (!n ? '' : typeof n === 'string' ? n : n.type === 'text' ? n.text ?? '' : (n.content ?? []).map(adfToText).join(n.type === 'doc' ? '\n' : ''));

const tone = (v) => (v >= 0.66 ? 'removed' : v >= 0.35 ? 'inprogress' : 'success');
const isDone = (s) => s === 'resolved' || s === 'closed';

function Panel() {
  const t = useT();
  const ctx = useProductContext();
  const issueKey = ctx?.extension?.issue?.key;
  const [state, setState] = useState({ loading: true });

  async function analyse() {
    setState({ loading: true });
    try {
      const r = await requestJira(`/rest/api/3/issue/${issueKey}?fields=summary,description`);
      const issue = await r.json();
      // Le jeton d'invocation Forge (FIT) authentifie l'appel : le backend verifie sa signature via JWKS.
      const res = await invokeRemote({
        path: '/api/v1/forge/triage',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: { issueKey, summary: issue.fields.summary, description: adfToText(issue.fields.description).slice(0, 20000) },
      });
      if (res.status >= 400) throw new Error(res.body?.message ?? `Erreur ${res.status}`);
      setState({ loading: false, data: res.body });
    } catch (e) {
      setState({ loading: false, error: e.message });
    }
  }

  useEffect(() => { if (issueKey) analyse(); }, [issueKey]);

  if (state.loading) return <Spinner label={t('pAnalysing')} />;
  if (state.error) return <SectionMessage appearance="error" title={t('unavailable')}><Text>{state.error}</Text></SectionMessage>;
  const d = state.data;
  const status = (s) => (isDone(s) ? t('sResolved') : s === 'pending' ? t('sPending') : t('sOpen'));
  const duplicates = (d.possibleDuplicates ?? []).filter((x) => !isDone(x.status));
  const handled = (d.possibleDuplicates ?? []).filter((x) => isDone(x.status));
  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={tone(d.frustration)}>{t('pFrus')} {pct(d.frustration)}</Lozenge>
        <Lozenge appearance="default">{t('pPrio')} : {d.suggestedPriority}</Lozenge>
        {d.rulesFired?.length ? <Lozenge appearance="new">{d.rulesFired.length} {t('pRules')}</Lozenge> : null}
      </Inline>

      {duplicates.length > 0 && (
        <SectionMessage appearance="warning" title={t('pDup')}>
          {duplicates.map((x) => <Text key={x.key}>{x.key} : {x.title} ({pct(x.score)})</Text>)}
        </SectionMessage>
      )}

      {handled.length > 0 && (
        <SectionMessage appearance="information" title={t('pSimilar')}>
          {handled.map((x) => <Text key={x.key}>{x.key} : {x.title} ({status(x.status)}, {pct(x.score)})</Text>)}
        </SectionMessage>
      )}

      <Box>
        <Heading size="small">{t('pKnow')}</Heading>
        {d.knowledge?.length ? d.knowledge.map((k) => (
          <Text key={k.id}>{k.url ? <Link href={k.url} openNewTab>{k.title}</Link> : k.title} ({pct(k.relevance)})</Text>
        )) : <Text>{t('pNoKnow')}</Text>}
      </Box>

      {d.videos?.length > 0 && (
        <Box>
          <Heading size="small">{t('videos')}</Heading>
          {d.videos.map((v) => (
            <Text key={v.url}><Link href={v.url} openNewTab>{v.title ?? v.url}</Link>{v.durationSec ? ` (${v.durationSec} ${t('seconds')})` : ''}</Text>
          ))}
        </Box>
      )}

      <Button onClick={analyse}>{t('pRe')}</Button>
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><Panel /></React.StrictMode>);
