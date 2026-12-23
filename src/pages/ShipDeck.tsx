import { useState } from "react";
import {
  Atom, BatteryCharging, Crosshair, Droplets, HeartPulse, Leaf, Plus, Shield,
  Stethoscope, Wind, Wrench,
} from "lucide-react";
import type { GameController } from "@/game/boot";
import { ROOM_DEFS, SPECIES } from "@/game/config";
import type { CrewMember, RoomKind, UiSnapshot } from "@/game/types";

type Act = (action: (controller: GameController) => void) => void;

const DECK_SLOTS: RoomKind[] = ["reactor", "lifeSupport", "engine", "shield", "water", "food", "infirmary", "munitions"];

const ROOM_ICONS = {
  reactor: Atom,
  lifeSupport: Wind,
  water: Droplets,
  food: Leaf,
  infirmary: Stethoscope,
  shield: Shield,
  munitions: Crosshair,
  engine: BatteryCharging,
};

export default function ShipDeck({ snapshot, act, compact = false, onExpand }: {
  snapshot: UiSnapshot;
  act: Act;
  compact?: boolean;
  onExpand?: () => void;
}) {
  const [selectedCrew, setSelectedCrew] = useState<string | null>(null);
  const [hint, setHint] = useState("Select crew, then click a room — or drag them there.");
  const selected = snapshot.crew.find((member) => member.id === selectedCrew && member.health > 0);
  const rooms = compact ? snapshot.rooms.map((room) => room.kind) : DECK_SLOTS;

  const assign = (kind: RoomKind | null, crewId = selectedCrew) => {
    if (!crewId) {
      setHint("Select a crew member first.");
      return;
    }
    act((controller) => controller.simulation.assignCrew(crewId, kind));
    const member = snapshot.crew.find((crew) => crew.id === crewId);
    setHint(kind ? `${member?.name ?? "Crew"} → ${ROOM_DEFS[kind].name}` : `${member?.name ?? "Crew"} → corridor`);
    setSelectedCrew(null);
  };

  return (
    <div className={`ship-deck ${compact ? "compact mini-deck" : "full"}`} data-testid={compact ? "mini-deck" : "full-deck"}>
      <div className="deck-heading">
        <div><span className="eyebrow">FSV–09 DECK PLAN</span>{!compact && <p>{hint}</p>}</div>
        {compact && <button onClick={onExpand} aria-label="Open full ship deck">OPEN DECK</button>}
      </div>

      {(
        <div
          className="corridor-drop"
          onClick={() => assign(null)}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => { event.preventDefault(); assign(null, event.dataTransfer.getData("crew-id")); }}
        >
          <span>CORRIDOR / UNASSIGNED</span>
          <div>{snapshot.crew.filter((member) => !member.assignment).map((member) => (
            <CrewToken key={member.id} member={member} selected={selectedCrew === member.id} select={() => setSelectedCrew(member.id)} showDetail={!compact} />
          ))}</div>
        </div>
      )}

      <div className="deck-grid">
        {rooms.map((kind, index) => {
          const room = snapshot.rooms.find((item) => item.kind === kind);
          const def = ROOM_DEFS[kind];
          const Icon = ROOM_ICONS[kind];
          if (!room) {
            if (compact) return null;
            return (
              <button
                key={kind}
                className={`deck-room empty slot-${index + 1}`}
                disabled={snapshot.scrap < def.cost}
                onClick={() => act((controller) => controller.simulation.buildRoom(kind))}
                data-testid={`build-${kind}`}
                aria-label={`Build ${def.name} for ${def.cost} scrap`}
              >
                <Plus size={17} /><strong>{def.name}</strong><small>{def.cost} SCRAP · {def.power} PWR</small>
              </button>
            );
          }
          const crew = snapshot.crew.find((member) => member.id === room.assignedCrew);
          const status = room.damaged ? "DAMAGED" : room.online ? "ONLINE" : "NO POWER";
          return (
            <div
              key={room.id}
              className={`deck-room installed slot-${index + 1} ${room.damaged ? "damaged" : ""} ${!room.online && !room.damaged ? "unpowered" : ""} ${selected ? "drop-ready" : ""}`}
              onClick={() => assign(kind)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => { event.preventDefault(); assign(kind, event.dataTransfer.getData("crew-id")); }}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") assign(kind); }}
              data-testid={`room-${kind}`}
              aria-label={`${def.name}, ${status}. Assign selected crew.`}
              style={{ "--room-color": def.color } as React.CSSProperties}
            >
              <div className="room-top"><Icon size={compact ? 14 : 18} /><strong>{compact ? def.short : def.name}</strong><i className="room-status-dot" /></div>
              {!compact && <div className="room-status">{status} · {def.power ? `${def.power} PWR` : `+${Math.floor(snapshot.powerCap)} PWR`}</div>}
              <div className="room-floor">
                {crew ? <CrewToken member={crew} selected={selectedCrew === crew.id} select={() => setSelectedCrew(crew.id)} showDetail={!compact} /> : <span>{compact ? "—" : "EMPTY STATION"}</span>}
              </div>
              {!compact && room.damaged && (
                <button
                  className="room-repair"
                  disabled={snapshot.scrap < 8}
                  onClick={(event) => { event.stopPropagation(); act((controller) => controller.simulation.repairRoom(room.id)); }}
                ><Wrench size={12} /> REPAIR · 8</button>
              )}
            </div>
          );
        })}
      </div>
      {compact && <div className="mini-hint">{selected ? `${selected.name} selected → choose room` : "CREW: SELECT → ROOM"}</div>}
    </div>
  );
}

function CrewToken({ member, selected, select, showDetail }: {
  member: CrewMember;
  selected: boolean;
  select: () => void;
  showDetail: boolean;
}) {
  const species = SPECIES[member.species];
  const initials = member.name.split(" ").map((part) => part[0]).join("");
  return (
    <button
      className={`crew-token ${selected ? "selected" : ""} ${member.health <= 0 ? "incapacitated" : ""}`}
      onClick={(event) => { event.stopPropagation(); select(); }}
      draggable={member.health > 0}
      onDragStart={(event) => { event.dataTransfer.setData("crew-id", member.id); event.dataTransfer.effectAllowed = "move"; select(); }}
      data-testid={`crew-token-${member.id}`}
      title={`${member.name} · ${species.name} · ${Math.ceil(member.health)} HP${member.assignment ? ` · ${ROOM_DEFS[member.assignment].name}` : " · Unassigned"}`}
      style={{ "--crew-color": species.color } as React.CSSProperties}
    >
      <span>{initials}</span>
      {showDetail && <div><strong>{member.name}</strong><small>{species.name} · {Math.ceil(member.health)} HP</small><i><b style={{ width: `${member.health}%` }} /></i></div>}
    </button>
  );
}
