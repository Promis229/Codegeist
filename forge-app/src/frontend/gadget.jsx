import React from 'react';
import ForgeReconciler, { Box, Inline, Lozenge, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { pct, riskTone, useRemote, useT } from './shared';

function Gadget() {
  const t = useT();
  const inc = useRemote('/intel/incidents/emerging');
  const risk = useRemote('/intel/customers-at-risk');
  if (inc.loading || risk.loading) return <Spinner label={t('loading')} />;
  if (inc.error || risk.error) return <SectionMessage appearance="error" title={t('unavailable')}><Text>{inc.error ?? risk.error}</Text></SectionMessage>;
  const incidents = inc.data.incidents.slice(0, 3);
  const customers = (risk.data.customers ?? []).filter((c) => c.level !== 'low').slice(0, 3);
  return (
    <Stack space="space.200">
      <Box>
        <Inline space="space.100"><Lozenge appearance={incidents.length ? 'removed' : 'success'}>{t('tabIncidents')} : {incidents.length}</Lozenge></Inline>
        {incidents.length ? incidents.map((i) => <Text key={i.component}>{i.component} : {i.ticketsLast6h} {t('tickets6h')}</Text>) : <Text>{t('noIncident')}</Text>}
      </Box>
      <Box>
        <Inline space="space.100"><Lozenge appearance={customers.length ? 'inprogress' : 'success'}>{t('tabRisk')} : {customers.length}</Lozenge></Inline>
        {customers.length ? customers.map((c) => <Text key={c.customer.id}>{c.customer.name} ({pct(c.churnRisk)})</Text>) : <Text>{t('noRisk')}</Text>}
      </Box>
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><Gadget /></React.StrictMode>);
