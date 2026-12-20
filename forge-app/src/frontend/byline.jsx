import React from 'react';
import ForgeReconciler, { Lozenge, SectionMessage, Spinner, Stack, Text, useProductContext } from '@forge/react';
import { pct, useRemote, useT } from './shared';

// Indicator under a Confluence page title: how many support requests has this page helped resolve?
function Byline() {
  const t = useT();
  const ctx = useProductContext();
  const id = ctx?.extension?.content?.id;
  const r = useRemote(id ? `/forge/kb/usage?sourceId=${encodeURIComponent(id)}` : '/forge/kb/usage?sourceId=none');
  // The page id arrives a moment after the first render: do not report "not synchronised" before it is known.
  if (!id || r.loading) return <Spinner label={t('loading')} />;
  if (r.error) return <SectionMessage appearance="error" title={t('unavailable')}><Text>{r.error}</Text></SectionMessage>;
  const d = r.data;
  if (!d.tracked) return <Text>{t('notTracked')}</Text>;
  return (
    <Stack space="space.100">
      <Text>{t('bylineSuggested')} {d.linkedTickets ?? 0} {t('bylineTickets')} ({d.resolvedWith ?? 0} {t('bylineResolved')})</Text>
      {d.usedInTickets > 0 && <Text>{t('bylineUsed')} {d.usedInTickets} {t('bylineTickets')} ({d.usedLast30Days} {t('last30')})</Text>}
      {d.helpfulRate !== null && <Lozenge appearance={d.helpfulRate >= 0.6 ? 'success' : 'removed'}>{pct(d.helpfulRate)} {t('helpful')}</Lozenge>}
      {d.verifiedDaysAgo !== null && <Text>{t('verified')} : {d.verifiedDaysAgo} {t('daysAgo')}</Text>}
      {d.needsReview ? <SectionMessage appearance="warning"><Text>{t('needsReview')}</Text></SectionMessage> : <Text>{t('healthy')}</Text>}
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><Byline /></React.StrictMode>);
