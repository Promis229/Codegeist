import React from 'react';
import ForgeReconciler, { Box, Button, Heading, Inline, Lozenge, SectionMessage, Spinner, Stack, Tab, TabList, TabPanel, Tabs, Text } from '@forge/react';
import { pct, riskTone, useRemote, useT } from './shared';
import { ComponentsTab } from './components-tab';

function Loader({ r, t, children }) {
  if (r.loading) return <Spinner label={t('loading')} />;
  if (r.error) return <SectionMessage appearance="error" title={t('unavailable')}><Text>{r.error}</Text><Button onClick={r.reload}>{t('retry')}</Button></SectionMessage>;
  return children(r.data);
}

function Incidents({ t }) {
  const r = useRemote('/intel/incidents/emerging');
  return (
    <Loader r={r} t={t}>
      {(d) => (d.incidents.length === 0 ? <SectionMessage appearance="success"><Text>{t('noIncident')}</Text></SectionMessage> : (
        <Stack space="space.200">
          {d.incidents.map((i) => (
            <SectionMessage key={i.component} appearance={i.severity === 'major' ? 'error' : 'warning'} title={`${i.component} : ${i.ticketsLast6h} ${t('tickets6h')}`}>
              <Inline space="space.100">
                <Lozenge appearance="default">{i.blastRadius.customers} {t('customers')}</Lozenge>
                {i.blastRadius.enterprise > 0 && <Lozenge appearance="removed">{i.blastRadius.enterprise} {t('enterprise')}</Lozenge>}
              </Inline>
              {i.suspectedDeploy && <Text>{t('suspectDeploy')} : {i.suspectedDeploy.name} ({i.suspectedDeploy.hoursBefore} {t('hoursBefore')})</Text>}
              {i.sample.map((s) => <Text key={s.key}>{s.key} : {s.title}</Text>)}
            </SectionMessage>
          ))}
        </Stack>
      ))}
    </Loader>
  );
}

function AtRisk({ t }) {
  const r = useRemote('/intel/customers-at-risk');
  return (
    <Loader r={r} t={t}>
      {(d) => {
        const list = (d.customers ?? []).filter((c) => c.level !== 'low').slice(0, 8);
        if (!list.length) return <SectionMessage appearance="success"><Text>{t('noRisk')}</Text></SectionMessage>;
        return (
          <Stack space="space.150">
            {list.map((c) => (
              <Inline key={c.customer.id} space="space.150" alignBlock="center">
                <Lozenge appearance={riskTone(c.level)}>{t('risk')} {pct(c.churnRisk)}</Lozenge>
                <Text>{c.customer.name}{c.customer.company ? ` (${c.customer.company})` : ''}</Text>
              </Inline>
            ))}
          </Stack>
        );
      }}
    </Loader>
  );
}

function Handoff({ t }) {
  const r = useRemote('/intel/handoff?hours=8');
  const block = (title, rows, line) => (
    <Box><Heading size="small">{title}</Heading>{rows.length ? rows.map(line) : <Text>{t('nothing')}</Text>}</Box>
  );
  return (
    <Loader r={r} t={t}>
      {(d) => (
        <Stack space="space.200">
          <Inline space="space.100">
            <Lozenge appearance="new">{d.stats.created} {t('created')}</Lozenge>
            <Lozenge appearance="success">{d.stats.resolved} {t('resolved')}</Lozenge>
            <Lozenge appearance="default">{d.stats.open} {t('open')}</Lozenge>
          </Inline>
          {block(t('critical'), d.critical, (x) => <Text key={x.key}>[{x.priority}] {x.key} : {x.title}</Text>)}
          {block(t('waiting'), d.waitingOnUs, (x) => <Text key={x.key}>{x.key} : {x.title} ({x.waiting_h} h)</Text>)}
          {block(t('tense'), d.tense, (x) => <Text key={x.key}>{x.key} : {x.title}</Text>)}
        </Stack>
      )}
    </Loader>
  );
}

function Integrity({ t }) {
  const r = useRemote('/forge/audit/status');
  return (
    <Loader r={r} t={t}>
      {(d) => {
        const a = d.lastAnchorCheck;
        return (
          <Stack space="space.200">
            <SectionMessage appearance={d.chainValid ? 'success' : 'error'} title={d.chainValid ? t('chainOk') : t('chainBroken')}>
              <Text>{d.entries} {t('entries')}</Text>
            </SectionMessage>
            {a ? (
              <SectionMessage appearance={a.consistent && a.chainValid ? 'success' : 'error'} title={a.consistent && a.chainValid ? t('anchorOk') : t('anchorBad')}>
                <Text>{t('checked')} : {new Date(a.checkedAt).toLocaleString()}</Text>
              </SectionMessage>
            ) : <SectionMessage appearance="information"><Text>{t('anchorNone')}</Text></SectionMessage>}
            <Text>{t('anchorHelp')}</Text>
            <Text>{t('encKey')} : {d.encryption.keyId}</Text>
          </Stack>
        );
      }}
    </Loader>
  );
}

function Console() {
  const t = useT();
  return (
    <Tabs id="kairos-console">
      <TabList>
        <Tab>{t('tabIncidents')}</Tab>
        <Tab>{t('tabRisk')}</Tab>
        <Tab>{t('tabHandoff')}</Tab>
        <Tab>{t('tabComponents')}</Tab>
        <Tab>{t('tabIntegrity')}</Tab>
      </TabList>
      <TabPanel><Incidents t={t} /></TabPanel>
      <TabPanel><AtRisk t={t} /></TabPanel>
      <TabPanel><Handoff t={t} /></TabPanel>
      <TabPanel><ComponentsTab t={t} /></TabPanel>
      <TabPanel><Integrity t={t} /></TabPanel>
    </Tabs>
  );
}

ForgeReconciler.render(<React.StrictMode><Console /></React.StrictMode>);
