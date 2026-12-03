import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";

export const pageSize = 20;

export function Pagination({ page, pageCount, onPrevious, onNext }: {
  page: number;
  pageCount: number;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <div className="pagination">
      <span>Page {page} of {pageCount.toLocaleString()}</span>
      <div className="flex gap-2">
        <Button variant="outline" aria-label="Previous page" disabled={page <= 1} onClick={onPrevious}><ChevronLeft size={17} /></Button>
        <Button variant="outline" aria-label="Next page" disabled={page >= pageCount} onClick={onNext}><ChevronRight size={17} /></Button>
      </div>
    </div>
  );
}
