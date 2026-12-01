import React from 'react';
import ForgeReconciler, { Lozenge, SectionMessage, Spinner, Stack, Text, useProductContext } from '@forge/react';
import { pct, useRemote, useT } from './shared';

// Indicateur sous le titre d'une page Confluence : combien de demandes de support cette page a-t-elle aidees a resoudre ?
function Byline() {
  const t = useT();
  const ctx = useProductContext();
  const id = ctx?.extension?.content?.id;
  const r = useRemote(id ? `/forge/kb/usage?sourceId=${encodeURIComponent(id)}` : '/forge/kb/usage?sourceId=none');
  if (r.loading) return <Spinner label={t('loading')} />;
  if (r.error) return <SectionMessage appearance="error" title={t('unavailable')}><Text>{r.error}</Text></SectionMessage>;
  const d = r.data;
  if (!d.tracked) return <Text>{t('notTracked')}</Text>;
  return (
    <Stack space="space.100">
      <Text>{t('bylineUsed')} {d.usedInTickets} {t('bylineTickets')} ({d.usedLast30Days} {t('last30')})</Text>
      {d.helpfulRate !== null && <Lozenge appearance={d.helpfulRate >= 0.6 ? 'success' : 'removed'}>{pct(d.helpfulRate)} {t('helpful')}</Lozenge>}
      {d.verifiedDaysAgo !== null && <Text>{t('verified')} : {d.verifiedDaysAgo} {t('daysAgo')}</Text>}
      {d.needsReview ? <SectionMessage appearance="warning"><Text>{t('needsReview')}</Text></SectionMessage> : <Text>{t('healthy')}</Text>}
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><Byline /></React.StrictMode>);
