"use client";
import Form from "next/form";
import { useEffect, useRef } from "react";

// Lists that open the page with the chosen values as soon as one changes, without moving the page.
// `lists`: [name, label, value, options as [value, text]]
export default function ListFilter({ action, lists, button }) {
  const form = useRef(null);
  const values = JSON.stringify(lists.map(([name, , value]) => [name, value]));

  // A link can change the choice too, for example a column of the chart
  useEffect(() => {
    for (const [name, value] of JSON.parse(values)) form.current.elements[name].value = value;
  }, [values]);

  return (
    <Form ref={form} action={action} scroll={false} className="filters" onChange={(e) => e.currentTarget.requestSubmit()}>
      {lists.map(([name, label, value, options]) => (
        <label key={name} className="filter">
          <span>{label}</span>
          <select name={name} defaultValue={value}>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select>
        </label>
      ))}
      <noscript><button className="btn btn-small">{button}</button></noscript>
    </Form>
  );
}
