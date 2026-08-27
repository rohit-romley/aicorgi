/**
 * Sketch-highlights Easy Apply fields that mention suggested keywords.
 * Read-only: we never fill or submit the form.
 */
import { findKeywordMatchingFields } from '@/lib/apply-field-match'
import { annotateElement, clearPageAnnotations } from './linkedin-annotate'

export const ASSIST_ANNOTATION_GROUP = 'assist'

export function highlightMatchingApplyFields(root: ParentNode, keywords: string[]): number {
  clearPageAnnotations(ASSIST_ANNOTATION_GROUP)
  const matches = findKeywordMatchingFields(root, keywords)
  for (const match of matches) {
    annotateElement(match.element, {
      group: ASSIST_ANNOTATION_GROUP,
      type: 'highlight',
      color: '#dd8448',
      animationDuration: 0,
    })
  }
  return matches.length
}

export function clearApplyFieldHighlights(): void {
  clearPageAnnotations(ASSIST_ANNOTATION_GROUP)
}
