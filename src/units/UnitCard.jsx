import React from "react";
import {
  BedDouble,
  Building,
  ChevronRight,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Store,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pill } from "../components/workspace";
import { contactLinks } from "../contact.js";
import { daysLeft } from "../domain.js";
import { date, money } from "../format.js";
import "./units.css";

const kinds = { Room: BedDouble, Apartment: Building, Shop: Store };

/** Call and WhatsApp buttons; shows nothing without a usable number. */
export function ContactButtons({ name, phone }) {
  const links = contactLinks(phone);
  if (!links) return null;
  return (
    <div className="contact-buttons">
      <a href={links.call} aria-label={`Call ${name}`}>
        <Phone aria-hidden="true" />
      </a>
      <a
        href={links.whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Message ${name} on WhatsApp`}
      >
        <MessageCircle aria-hidden="true" />
      </a>
    </div>
  );
}

function status(tenant) {
  if (!tenant) return ["amber", "Available"];
  if (tenant.archived) return ["gray", "Archived"];
  return daysLeft(tenant.end) < 0 ? ["red", "Ended"] : ["", "Occupied"];
}

/**
 * @param {{ unit: object, tenant?: object, currency: string,
 *   onShow: (type: string, id: string) => void, onView: (tenant: object) => void }} props
 */
export default function UnitCard({ unit, tenant, currency, onShow, onView }) {
  const kind = unit.kind || "Room";
  const Icon = kinds[kind] ?? BedDouble;
  const [tone, label] = status(tenant);
  return (
    <article className="unit-card">
      <div className="unit-card-head">
        <span className={`unit-kind ${kind.toLowerCase()}`} aria-hidden="true">
          <Icon />
        </span>
        <div className="unit-card-name">
          <h3>{unit.name}</h3>
          <p className="quiet">{[kind, unit.note].filter(Boolean).join(", ")}</p>
        </div>
        <Pill tone={tone}>{label}</Pill>
        <button
          type="button"
          className="unit-edit"
          aria-label={`Edit ${unit.name}`}
          onClick={() => onShow("room", unit.id)}
        >
          <Pencil aria-hidden="true" />
        </button>
      </div>
      {tenant ? (
        <>
          <div className="unit-tenant">
            <button type="button" onClick={() => onView(tenant)}>
              <span>
                <span className="person-name">{tenant.name}</span>
                <span className="quiet">
                  {daysLeft(tenant.end) < 0 ? "Ended" : "Until"}{" "}
                  {date(tenant.end)}
                </span>
              </span>
              <ChevronRight aria-hidden="true" />
            </button>
            <ContactButtons name={tenant.name} phone={tenant.phone} />
          </div>
          <p className="unit-rent">
            <span className="quiet">Rent per {tenant.frequency}</span>
            <strong>{money(tenant.rent, currency)}</strong>
          </p>
        </>
      ) : (
        <Button
          className="unit-add"
          variant="outline"
          aria-label={`Add tenant to ${unit.name}`}
          onClick={() => onShow("tenancy", unit.id)}
        >
          <Plus />
          Add tenant
        </Button>
      )}
    </article>
  );
}
