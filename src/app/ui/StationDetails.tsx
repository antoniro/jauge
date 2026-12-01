// What a station's card unfolds to show: why the savings are what they are, its other fuels, the price chart,
// "Ma référence" and "Prix inexact ?".
import { useCallback } from 'react'
import { loadHistory } from '../data/source'
import { FUEL_LABEL, fmtKm, fmtMoney, fmtPrice, isNothing, signedMoney } from '../domain/format'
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
}

export function StationDetails({ fuel, ranked, shown, actions }: Props) {
  const { station, isReference } = ranked
  const { reference, referencePicked } = shown
  const { id } = station
  const history = useCallback((from: number, to: number) => loadHistory(station, fuel, from, to), [station, fuel])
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
            <em>{signedMoney(ranked.priceSaving)} $</em>
          </p>
          <p>
            <span>
              Détour
              <small>≈ {fmtKm(ranked.extraKm)} km de plus, aller-retour</small>
            </span>
            <em>{isNothing(ranked.detourCost) ? fmtMoney(0) : `−${fmtMoney(ranked.detourCost)}`} $</em>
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
      <PriceChart key={fuel} price={ranked.price} load={history} />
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
            actions.openSheet({ report: id })
          }}
        >
          <IconFlag />
          Prix inexact ?
        </button>
      </div>
    </>
  )
}
