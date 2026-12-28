/**
 * [INPUT]: 站主公开文案与本页表单。
 * [OUTPUT]: 按购买主体显示入口、定价、常见问题和本机报价编辑、预览与打印。
 * [POS]: 只在新站替换占位组件，保留上游路由头。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { useState } from 'react'
import copy from './product-home.json'
import './product-home.css'

export function ProductHome() {
  const [hours, setHours] = useState('16')
  const [rate, setRate] = useState('75')
  const [task, setTask] = useState('Design review')
  const [client,setClient] = useState('')
  const [review,setReview] = useState(false)
  const account=copy.access==='account'
  const entry=account?'/sign-up':copy.access==='anonymous'?'/api/commerce/project':'#faq'
  const quote = copy.demo === 'quote'
  const value = Math.round(Number(hours) * Number(rate) * 100) / 100
  const valid = !!task.trim() && Number(hours)>0 && Number(rate)>0 && Number.isFinite(value) && value>0 && value<1e10
  return <div className="xy-product" data-direction={copy.direction} lang="en">
    <header><strong><svg aria-hidden="true" viewBox="0 0 32 32"><path d="M2 4h7v17h18v7H2zm11 0h7v7h9v6H13z" fill="currentColor"/></svg>{copy.name}</strong><nav><a href="#pricing">Pricing</a><a href="#faq">FAQ</a>{account && <a href="/account">Account ↗</a>}</nav></header>
    <main>
      <section className="xy-cover">
        <div>
          <small>{copy.audience}</small><h1>{copy.title}</h1><p>{copy.description}</p>
          {quote ? <button type="button" className="xy-customize" onClick={()=>{setReview(false);requestAnimationFrame(()=>{const field=document.querySelector<HTMLInputElement>('#estimate input');field?.focus();field?.select()})}}>Customize quote ↗</button> : <a className="xy-action" href={entry}>{copy.action}</a>}
        </div>
        {quote ? <section id="estimate" aria-label="Estimate">
          <div className="quote-top"><small>{review?'Quote preview':'Project estimate'}</small><span>USD</span></div>
          <div className="quote-fields" hidden={review}>
          <label>Prepared for<input placeholder="Client name (optional)" value={client} maxLength={65} onChange={e=>setClient(e.target.value)}/></label>
          <label>Service<input maxLength={70} value={task} onChange={e=>setTask(e.target.value)}/></label>
          <div className="xy-values">
            <label>Hours<input type="number" min="0" step="any" value={hours} onChange={e=>setHours(e.target.value)} /></label>
            <label>Hourly rate<input type="number" min="0" step="any" value={rate} onChange={e=>setRate(e.target.value)} /></label>
          </div>
          </div>
          <div className="quote-readout" data-preview={review}>
            <h2>{client.trim() || 'Project estimate'}</h2><p>{task}</p>
            <p>{hours} hours × ${rate} / hour</p>
          </div>
          <div className="quote-total"><span>Estimated total</span><output aria-live="polite">{valid ? '$'+value.toLocaleString('en-US',{minimumFractionDigits:2, maximumFractionDigits:2}) : 'Check the service, hours and rate.'}</output></div>
          <div className="quote-buttons">
            <button type="button" className="xy-action" disabled={!valid} onClick={()=>setReview(!review)}>{review?'Edit quote':'Preview quote'} <span aria-hidden="true">↗</span></button>
            <button type="button" disabled={!valid} onClick={()=>window.print()}>{copy.action}</button>
          </div>
        </section> : <section className="xy-start">
          <small>Getting started</small>
          <h2>Your workspace</h2>
          {account ? <><a href="/sign-in">Sign in →</a><a href="/account/profile">Profile →</a><a href="/account/support">Support →</a></> : <a href={entry}>{copy.access==='anonymous'?'Project access':'Learn more'} →</a>}
        </section>}
      </section>
      <section id="pricing"><h2>Pricing</h2><p>{quote ? 'Create and print this estimate for free. No sign-up required.' : copy.pricing}</p></section>
      <section id="faq"><h2>FAQ</h2>
        {quote && <details><summary>Where is my estimate saved?</summary><p>It stays in this tab until you refresh. Select Print and choose Save as PDF to keep a copy.</p></details>}
        {account ? <details><summary>How can I get help?</summary><a href="/account/support">Open a support ticket in your account →</a></details> : <details><summary>How is my information used?</summary><a href="/privacy">View privacy policy →</a></details>}
      </section>
    </main>
    <footer><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/refund">Refunds</a></footer>
  </div>
}
