import { useState } from 'react'

// The dashboard's two chart shapes. Each shows one series, in Deep Crimson.

type Item = { label: string; value: number }

const count = (n: number) => n.toLocaleString('en-US')

// A round number at or above the highest value, easy to halve
function roundTop(max: number) {
  if (max <= 4) return max <= 2 ? 2 : 4
  const step = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 4, 6, 8, 10].map((m) => m * step).find((n) => n >= max)!
}

// Columns over time. Point at one (or tab to the chart and use the arrow
// keys) to read it; the same numbers are in the table underneath.
export function Columns({ items, unit, summary }: { items: Item[]; unit: string; summary: string }) {
  const [active, setActive] = useState<number | null>(null)
  const top = roundTop(Math.max(...items.map((i) => i.value)))
  const shown = active === null ? undefined : items[active]
  const step = (by: number) =>
    setActive((a) => (a === null ? items.length - 1 : Math.min(items.length - 1, Math.max(0, a + by))))

  return (
    <div className="an-chart">
      <div className="an-chart__scale" aria-hidden="true">
        <span>{count(top)}</span>
        <span>{count(top / 2)}</span>
        <span>0</span>
      </div>
      <div
        className="an-chart__plot"
        role="img"
        aria-label={summary}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') step(-1)
          if (e.key === 'ArrowRight') step(1)
        }}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
      >
        {items.map((item, i) => (
          <div
            key={item.label}
            className={`an-chart__slot${i === active ? ' is-active' : ''}`}
            onPointerEnter={() => setActive(i)}
          >
            {item.value > 0 && <div style={{ height: `${(item.value / top) * 100}%` }} />}
          </div>
        ))}
        {shown && (
          <p
            className="an-chart__tip"
            style={{ left: `clamp(70px, ${((active! + 0.5) / items.length) * 100}%, calc(100% - 70px))` }}
          >
            <strong>{count(shown.value)}</strong> {unit}
            <span>{shown.label}</span>
          </p>
        )}
      </div>
      <div className="an-chart__ends" aria-hidden="true">
        <span>{items[0].label}</span>
        <span>{items[items.length - 1].label}</span>
      </div>
      <details className="an-chart__table">
        <summary>Show as a table</summary>
        <div className="an-scroll">
          <table>
            <tbody>
              {items.map((item) => (
                <tr key={item.label}>
                  <th scope="row">{item.label}</th>
                  <td className="an-num">{count(item.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

// A ranked list with a bar and a number on each row
export function Bars({ items }: { items: Item[] }) {
  const top = Math.max(1, ...items.map((i) => i.value))
  return (
    <ul className="an-bars">
      {items.map((item) => (
        <li key={item.label}>
          <span className="an-bars__label">{item.label}</span>
          <span className="an-num">{count(item.value)}</span>
          <span className="an-bars__track" aria-hidden="true">
            {item.value > 0 && <span style={{ width: `${(item.value / top) * 100}%` }} />}
          </span>
        </li>
      ))}
    </ul>
  )
}
