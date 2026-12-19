import { useToast } from '../context/ToastContext'
import { copyToClipboard } from '../utils/clipboard'

const parseInlineCode = (text) => {
  if (!text) return ''
  const codeParts = text.split(/(`.*?`)/g)
  return codeParts.map((cp, cpIdx) => {
    if (cp.startsWith('`') && cp.endsWith('`')) {
      const codeText = cp.slice(1, -1)
      return (
        <code key={cpIdx} className="md-inline-code">
          {codeText}
        </code>
      )
    }
    return cp
  })
}

const parseInline = (text) => {
  if (!text) return ''
  const boldParts = text.split(/(\*\*.*?\*\*)/g)
  return boldParts.map((bp, bpIdx) => {
    if (bp.startsWith('**') && bp.endsWith('**')) {
      const boldText = bp.slice(2, -2)
      return (
        <strong key={bpIdx} className="md-strong">
          {parseInlineCode(boldText)}
        </strong>
      )
    }
    return parseInlineCode(bp)
  })
}

export default function MarkdownRenderer({ text }) {
  const { toast } = useToast()
  if (!text) return null

  const parts = text.split(/(```[\s\S]*?```)/g)

  return parts.map((part, index) => {
    if (part.startsWith('```')) {
      const match = part.match(/```(\w*)\n([\s\S]*?)```/)
      const language = match ? match[1] : ''
      const code = match ? match[2] : part.slice(3, -3)

      return (
        <div key={index} className="code-block-wrapper">
          {language && (
            <div className="code-block-header">
              <span className="code-block-lang">{language.toUpperCase()}</span>
              <button
                type="button"
                className="code-block-copy"
                onClick={async () => {
                  const ok = await copyToClipboard(code)
                  if (ok) toast.success('Code copied to clipboard!')
                  else toast.error('Unable to copy code.')
                }}
              >
                Copy
              </button>
            </div>
          )}
          <pre className="code-block-pre">
            <code>{code}</code>
          </pre>
        </div>
      )
    }

    const lines = part.split('\n')
    const elements = []
    let currentList = null
    let currentListType = null

    const flushList = (key) => {
      if (currentList) {
        if (currentListType === 'ul') {
          elements.push(
            <ul key={key} className="md-ul">
              {currentList}
            </ul>
          )
        } else {
          elements.push(
            <ol key={key} className="md-ol">
              {currentList}
            </ol>
          )
        }
        currentList = null
        currentListType = null
      }
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const headerMatch = line.match(/^(#{1,6})\s+(.*)$/)
      if (headerMatch) {
        flushList(`list-${index}-${i}`)
        const level = headerMatch[1].length
        const Tag = `h${level}`
        elements.push(
          <Tag key={`h-${index}-${i}`} className={`md-h${level}`}>
            {parseInline(headerMatch[2])}
          </Tag>
        )
        continue
      }

      const bulletMatch = line.match(/^[-*+]\s+(.*)$/)
      if (bulletMatch) {
        if (currentListType !== 'ul') {
          flushList(`list-${index}-${i}`)
          currentListType = 'ul'
          currentList = []
        }
        currentList.push(<li key={`li-${index}-${i}`}>{parseInline(bulletMatch[1])}</li>)
        continue
      }

      const numberedMatch = line.match(/^(\d+)\.\s+(.*)$/)
      if (numberedMatch) {
        if (currentListType !== 'ol') {
          flushList(`list-${index}-${i}`)
          currentListType = 'ol'
          currentList = []
        }
        currentList.push(<li key={`li-${index}-${i}`}>{parseInline(numberedMatch[2])}</li>)
        continue
      }

      flushList(`list-${index}-${i}`)
      if (line.trim() === '') {
        elements.push(<div key={`space-${index}-${i}`} className="md-space" />)
      } else {
        elements.push(
          <p key={`p-${index}-${i}`} className="md-p">
            {parseInline(line)}
          </p>
        )
      }
    }
    flushList(`list-end-${index}`)
    return (
      <div key={index} className="md-block">
        {elements}
      </div>
    )
  })
}

