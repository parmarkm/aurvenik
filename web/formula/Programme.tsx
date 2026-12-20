import { newId } from '../operation'
import { blankStage, type Programme, type Stage } from '../../shared/formula'
import { Numeric, Order, Text } from './Fields'
import type { FormProps } from './Overview'

type Settings = { p: Programme; patch: (value: Partial<Programme>) => void }

function StageTargets({ s, set }: { s: Stage; set: (patch: Partial<Stage>) => void }) {
  return <div className="formula-fields">
    <Text label="Cycle or component" value={s.component} set={component => set({ component })}/>
    <Text label="Cycle preheat (°C)" value={s.preheat} set={preheat => set({ preheat })}/>
    <Numeric label="Temperature (°C)" value={s.temperature} set={temperature => set({ temperature })}/>
    <Numeric label="Minimum (min)" value={s.min} set={min => set({ min })}/>
    <Numeric label="Maximum (min)" value={s.max} set={max => set({ max })}/>
    <Text label="Fan setting" value={s.fan} set={fan => set({ fan })}/>
    <Text label="Steam input" value={s.steam} set={steam => set({ steam })}/>
    <Text label="First check (min)" value={s.firstCheck} set={firstCheck => set({ firstCheck })}/>
    <Text label="Recheck (min)" value={s.recheck} set={recheck => set({ recheck })}/>
    <Text label="Doneness test" value={s.endpoint} set={endpoint => set({ endpoint })}/>
  </div>
}

function Oven({ p, patch }: Settings) {
  const set = (stages: Stage[]) => patch({ stages })
  return <>
    <div className="formula-fields">
      <Text label="Oven model or Off" value={p.oven} set={oven => patch({ oven })}/>
      {p.oven !== 'Off' && <>
        <Text label="Preheat (°C)" value={p.preheat} set={preheat => patch({ preheat })}/>
        <Text label="Tray dimensions" value={p.tray} set={tray => patch({ tray })}/>
        <Text label="Rails from bottom" value={p.rails} set={rails => patch({ rails })}/>
        <Text label="Panel setup" multiline value={p.setup} set={setup => patch({ setup })}/>
      </>}
    </div>
    {p.stages.map((s, i) => <article className="formula-row" key={s.id}>
      <div className="workspace-fields"><b>Heating stage {i + 1}</b>
        <Order rows={p.stages} set={set} index={i} label={'stage ' + (i + 1)}/>
      </div>
      <StageTargets s={s} set={fields => set(p.stages.with(i, { ...s, ...fields }))}/>
    </article>)}
    {p.oven !== 'Off' && <button className="secondary" onClick={() => set([...p.stages, blankStage(newId())])}>
      Add heating stage
    </button>}
  </>
}

function Proof({ p, patch }: Settings) {
  return <div className="formula-fields">
    <Text label="Proofer, alternative or Off" value={p.proofer} set={proofer => patch({ proofer })}/>
    {p.proofer !== 'Off' && <>
      <Text label="Proofing programme" multiline value={p.proof} set={proof => patch({ proof })}/>
      <Text label="Proof temperature (°C)" value={p.proofTemperature} set={proofTemperature => patch({ proofTemperature })}/>
      <Text label="Target humidity (%)" value={p.humidity} set={humidity => patch({ humidity })}/>
      <Text label="Proof duration (min)" value={p.proofTime} set={proofTime => patch({ proofTime })}/>
      <Text label="Rise target and failure signs" value={p.rise} set={rise => patch({ rise })}/>
    </>}
  </div>
}

export function Equipment({ formula: { programme: p }, update }: FormProps) {
  const patch = (value: Partial<Programme>) => update({ programme: { ...p, ...value } })
  return <section className="workspace-stack">
    <h3>Equipment programme</h3>
    <p>Targets only. Record measured readings separately during the trial.</p>
    <div className="workspace-fields">
      <button className="secondary" onClick={() => patch({ oven: 'XEFR-06EU-ELRV' })}>Use UNOX oven</button>
      <button className="secondary" onClick={() => patch({ proofer: 'XEKPT-10EU-C' })}>Use UNOX proofer</button>
    </div>
    <Proof p={p} patch={patch}/>
    <Oven p={p} patch={patch}/>
    <div className="formula-fields wide">
      <Text label="Station" multiline value={p.station} set={station => patch({ station })}/>
      <Text label="Calibration check" multiline value={p.calibration} set={calibration => patch({ calibration })}/>
      <Text label="Load instructions" multiline value={p.load} set={load => patch({ load })}/>
      <Text label="Other equipment and settings" multiline value={p.equipment} set={equipment => patch({ equipment })}/>
      <Text label="Texture test" multiline value={p.texture} set={texture => patch({ texture })}/>
    </div>
  </section>
}
