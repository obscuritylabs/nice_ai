import { createColumnHelper, flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { variantLabel, type Catalog, type Evidence } from "../catalog";
import { assessmentDimensions, assessmentLabels } from "../outcome-timeline";
import { pageSize, Pagination } from "./pagination";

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
      header: "Catalog assessment",
      cell: ({ row }) => {
        const assessments = catalog.assessmentsByFinding.get(row.original.id);
        return assessments?.length ? assessments.map(assessment => <div key={assessment.assessmentId} className="assessment-summary">
          <dl>{assessmentDimensions.map(dimension => <div key={dimension}>
            <dt>{assessmentLabels[dimension]}</dt>
            <dd><span className="assessment-tag" data-rating={assessment[dimension]}>{assessment[dimension]}</span></dd>
          </div>)}</dl>
          <span className="record-secondary">{assessment.draft ? "Draft" : "Reviewed"}</span>
        </div>) : <span className="muted">No catalog assessment</span>;
      },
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
    initialState: { pagination: { pageSize } },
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
    <Pagination page={table.getState().pagination.pageIndex + 1} pageCount={table.getPageCount()}
      onPrevious={() => table.previousPage()} onNext={() => table.nextPage()} />
  </>;
}
