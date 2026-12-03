// What a station's card unfolds to show: why the savings are what they are, its other fuels, the price chart,
// "Ma référence" and "Prix inexact ?".
import { FUEL_LABEL, fmtDetourKm, fmtPrice, signedCents } from '../domain/format'
import type { RankingShown } from '../domain/looking'
import type { Ranked } from '../domain/ranking'
import type { Fuel } from '../domain/station'
import { FUELS } from '../domain/station'
import type { Actions } from '../state/useScreen'
import { IconCheck, IconFlag, IconPinMark } from './icons'
import { PriceChart } from './PriceChart'

interface Props {
  fuel: Fuel
  ranked: Ranked
  shown: RankingShown
  actions: Actions
  /** the card is unfolded: the details are in view */
  open: boolean
}

export function StationDetails({ fuel, ranked, shown, actions, open }: Props) {
  const { station, isReference } = ranked
  const { reference, referencePicked } = shown
  const { id } = station
  // The two lines are the rounded parts of the amount, so they add up to it exactly. The second is driving saved
  // when it saves money, or, at 0,00 $, when the station is closer at all
  const closer = ranked.detourCents < 0 || (ranked.detourCents === 0 && ranked.extraKm < 0)
  return (
    <>
      {!isReference && (
        <div className="savings-why" aria-label="D’où vient ce montant">
          <p>
            <span>
              Prix
              <small>
                {fmtPrice(ranked.price)} contre {fmtPrice(reference.price)}
              </small>
            </span>
            <em>{signedCents(-ranked.priceCents)} $</em>
          </p>
          <p>
            <span>
              {closer ? 'Moins de route' : 'Détour'}
              <small>
                ≈ {fmtDetourKm(Math.abs(ranked.extraKm), ranked.detourCents)} km de {closer ? 'moins' : 'plus'},
                aller-retour
              </small>
            </span>
            <em>{signedCents(ranked.detourCents)} $</em>
          </p>
        </div>
      )}
      <div className="other-fuels">
        {FUELS.filter((other) => other !== fuel).map((other) => (
          <p key={other}>
            <span>{FUEL_LABEL[other]}</span>
            <b>{station.prices[other] == null ? '—' : fmtPrice(station.prices[other])}</b>
          </p>
        ))}
      </div>
      <PriceChart key={fuel} station={station} fuel={fuel} inView={open} />
      <div className="card-actions">
        <button
          className="outline-button"
          aria-pressed={isReference}
          disabled={isReference && !referencePicked}
          onClick={(e) => {
            e.stopPropagation()
            if (isReference) actions.dropReference()
            else actions.makeReference(id)
          }}
        >
          {isReference ? <IconCheck /> : <IconPinMark />}Ma référence
        </button>
        <button
          className="outline-button"
          onClick={(e) => {
            e.stopPropagation()
            actions.openSheet('report')
          }}
        >
          <IconFlag />
          Prix inexact ?
        </button>
      </div>
    </>
  )
}
