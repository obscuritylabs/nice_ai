import { createColumnHelper, flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { alignmentLabels, outcomeLabels, variantLabel, type Catalog, type Evidence } from "../catalog";
import { Button } from "./button";

export function EvidenceTags({ record }: { record: Evidence }) {
  return <span className="tags">
    <span className={`tag ${record.alignment}`}>{alignmentLabels[record.alignment]}</span>
    <span className={`tag ${record.outcome === "not met" ? "not-met" : record.outcome}`}>{outcomeLabels[record.outcome]}</span>
  </span>;
}

const column = createColumnHelper<Evidence>();

export function EvidenceGrid({ catalog, records, selected, href, compact }: {
  catalog: Catalog;
  records: Evidence[];
  selected?: string;
  href: (id: string) => string;
  compact: boolean;
}) {
  const columns = useMemo(() => [
    column.accessor("title", {
      header: "Finding",
      cell: ({ row }) => {
        const record = row.original;
        const study = catalog.studies[record.study];
        return <>
          <Link to={href(record.id)} aria-current={selected === record.id ? "true" : undefined} className="record-title">
            {record.title}
          </Link>
          <span className="record-secondary">{study.title}</span>
          {compact && <span className="record-secondary">{record.niceId} · {variantLabel(
            catalog.variants.get(record.variantId)!, catalog.models.get(catalog.variants.get(record.variantId)!.modelId)!,
          )}</span>}
        </>;
      },
    }),
    column.accessor("niceId", {
      header: "NICE",
      cell: info => <span className="identifier">{info.getValue()}</span>,
    }),
    column.accessor(record => {
      const variant = catalog.variants.get(record.variantId)!;
      return variantLabel(variant, catalog.models.get(variant.modelId)!);
    }, { id: "variant", header: "Model variant" }),
    column.display({
      id: "classification",
      header: "Alignment / outcome",
      cell: ({ row }) => <EvidenceTags record={row.original} />,
    }),
  ], [catalog, compact, href, selected]);
  const [sorting, setSorting] = useState<import("@tanstack/react-table").SortingState>([]);
  const table = useReactTable({
    data: records,
    columns,
    getRowId: record => record.id,
    state: { sorting, columnVisibility: { niceId: !compact, variant: !compact } },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 20 } },
  });

  if (!records.length) return <p className="empty-state">No evidence matches this view.</p>;
  return <>
    <div className="table-wrap">
      <table className="evidence-table">
        <thead>{table.getHeaderGroups().map(group => <tr key={group.id}>
          {group.headers.map(header => {
            const sorted = header.column.getIsSorted();
            const label = flexRender(header.column.columnDef.header, header.getContext());
            return <th key={header.id} scope="col" aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}>
              {header.column.getCanSort() ? (
                <button type="button" onClick={header.column.getToggleSortingHandler()}>
                  {label}
                  {sorted === "asc" ? <ArrowUp size={14} /> : sorted === "desc" ? <ArrowDown size={14} /> : <ArrowUpDown size={14} />}
                </button>
              ) : label}
            </th>;
          })}
        </tr>)}</thead>
        <tbody>{table.getRowModel().rows.map(row => (
          <tr key={row.id} data-selected={row.id === selected || undefined}>
            {row.getVisibleCells().map(cell => <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
    <div className="pagination">
      <span>Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount().toLocaleString()}</span>
      <div className="flex gap-2">
        <Button variant="outline" aria-label="Previous page" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}><ChevronLeft size={17} /></Button>
        <Button variant="outline" aria-label="Next page" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}><ChevronRight size={17} /></Button>
      </div>
    </div>
  </>;
}
