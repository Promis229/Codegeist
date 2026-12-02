import React, { useState } from 'react';
import { Button, Heading, Inline, Lozenge, SectionMessage, Spinner, Stack, Text, Textfield } from '@forge/react';
import { useRemote } from './shared';

// Onglet « Composants » de la console : demandes de support et deploiements relies a un composant (champ « composant » des demandes).
function Insights({ name, t }) {
  const r = useRemote(`/forge/component/insights?name=${encodeURIComponent(name)}`);
  if (r.loading) return <Spinner label={t('loading')} />;
  if (r.error) return <SectionMessage appearance="error" title={t('unavailable')}><Text>{r.error}</Text></SectionMessage>;
  const d = r.data;
  if (!d.tickets.last30d && !d.tickets.open && !d.recentDeploys.length) return <SectionMessage appearance="information"><Text>{t('cNone')}</Text></SectionMessage>;
  return (
    <Stack space="space.200">
      <Heading size="small">{d.component}</Heading>
      <Inline space="space.100">
        <Lozenge appearance={d.tickets.open ? 'inprogress' : 'success'}>{t('cOpen')} : {d.tickets.open}</Lozenge>
        <Lozenge appearance="default">{t('cWeek')} : {d.tickets.last7d}</Lozenge>
        <Lozenge appearance="default">{t('cMonth')} : {d.tickets.last30d}</Lozenge>
        {d.avgFrustration != null && <Lozenge appearance={d.avgFrustration >= 0.5 ? 'removed' : 'default'}>{t('cFrus')} : {Math.round(d.avgFrustration * 100)} %</Lozenge>}
      </Inline>
      {d.topOpen.map((x) => <Text key={x.key}>[{x.priority}] {x.key} : {x.title}</Text>)}
      {d.recentDeploys.length > 0 && <Text>{t('cDeploys')} : {d.recentDeploys.map((x) => `${x.name}${x.version ? ` ${x.version}` : ''}`).join(', ')}</Text>}
    </Stack>
  );
}

export function ComponentsTab({ t }) {
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState('');
  return (
    <Stack space="space.150">
      <Text>{t('cAsk')}</Text>
      <Inline space="space.100">
        {/* Champ non controle : un champ controle rejoue la valeur a chaque frappe a travers le pont Forge et perd des caracteres. */}
        <Textfield name="component" defaultValue="" onChange={(e) => setTyped(e.target.value)} />
        <Button onClick={() => typed.trim() && setAsked(typed.trim())}>{t('cGo')}</Button>
      </Inline>
      {asked && <Insights name={asked} t={t} />}
    </Stack>
  );
}
