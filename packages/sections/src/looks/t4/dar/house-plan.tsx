import { useId } from "react";

const STREET = { x: 74, y: 392 };
const DOOR = { x: 268, y: 392 };
const HALL = { x: 268, y: 292 };
const ROOM = { x: 150, y: 168 };

/** Where an order stands at each of its steps, from the street inwards. */
function stops(steps: number) {
  if (steps === 1) return [STREET];
  if (steps === 2) return [STREET, ROOM];
  if (steps === 3) return [STREET, DOOR, ROOM];
  return [STREET, DOOR, HALL, ROOM];
}

/** A small house drawn from above: the street, the front door, and the way
 *  to the living room, with a mark at each step of the order. */
export function HousePlan({ steps }: { steps: number }) {
  const walked = useId();
  const route = "M74 392H250Q268 392 268 374V262Q268 236 244 224L150 168";
  return (
    <svg className="t4ps-plan" viewBox="0 0 440 430" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      {/* the rooms in the colours of the walk: living, bedroom, dining */}
      <g stroke="none">
        <path className="t4ps-living" d="M44 38H232V238H44Z" />
        <path className="t4ps-bed" d="M232 38H396V204H232Z" />
        <path className="t4ps-dine" d="M44 238H232V322H44Z" />
      </g>
      {/* outer walls, two lines thick, with the front door left open */}
      <path d="M240 330H36V30H404V330H298M240 322H44V38H396V322H298M240 330v-8M298 330v-8" />
      <path d="M298 322A56 56 0 0 0 242 266M242 266v56" strokeWidth="1" />
      {/* bedroom, kitchen and the door between */}
      <path d="M228 38v72M228 156v52M228 208h40M316 208h80M236 38v64M236 164v36h32M316 200h80M44 238h60M150 238h20" />
      {/* living room: sofa, rug, table, plant */}
      <path d="M64 58h110v40H64zM64 58h12v40H64zM162 58h12v40h-12zM76 86h86" />
      <rect x="72" y="112" width="110" height="96" strokeDasharray="3 4" strokeWidth="1" />
      <circle cx="120" cy="140" r="17" />
      <circle cx="68" cy="222" r="9" />
      {/* bedroom: the bed */}
      <path d="M290 50h84v96h-84zM290 74h84M300 54h28v16h-28zM336 54h28v16h-28z" />
      {/* kitchen: counter and sink */}
      <path d="M372 214v104M378 226h12v18h-12zM56 252v60h70v-22H78v-38zM60 292h12v12H60z" />
      {/* the street */}
      <path d="M0 372h440M0 418h440" strokeWidth="1" />
      <mask id={walked} style={{ maskType: "alpha" }} maskUnits="userSpaceOnUse" x="0" y="0" width="440" height="430">
        <path className="t4ps-walked" d={route} pathLength="1" strokeWidth="9" />
      </mask>
      <path className="t4ps-route" d={route} mask={`url(#${walked})`} />
      {stops(steps).map((m, i) => (
        <g key={`${m.x}-${m.y}`}>
          <circle className="t4ps-dot" cx={m.x} cy={m.y} r="14" />
          <text x={m.x} y={m.y + 5}>
            {i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}
