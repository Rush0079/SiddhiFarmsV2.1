import Swal from 'sweetalert2'

// Custom themed SweetAlert2 instance tailored to Siddhi Farm Resort styling
const themeSwal = Swal.mixin({
  customClass: {
    popup: 'rounded-3xl border border-[#dfe7dc] shadow-2xl p-6 font-sans',
    title: 'text-xl font-serif text-[#173d35] font-bold',
    htmlContainer: 'text-sm text-slate-600 leading-relaxed',
    confirmButton: 'button-primary px-6 py-2.5 rounded-full font-medium text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-md',
    cancelButton: 'px-5 py-2.5 rounded-full font-medium text-sm text-slate-600 bg-slate-100 hover:bg-slate-200 ml-2 inline-flex items-center justify-center cursor-pointer',
    denyButton: 'px-5 py-2.5 rounded-full font-medium text-sm text-red-700 bg-red-50 hover:bg-red-100 ml-2 inline-flex items-center justify-center cursor-pointer',
  },
  buttonsStyling: false,
  confirmButtonColor: '#173d35',
})

/**
 * Display a success alert
 */
export async function showSuccess(title, text = '') {
  return themeSwal.fire({
    icon: 'success',
    iconColor: '#315d4c',
    title,
    text,
    confirmButtonText: 'Great!',
  })
}

/**
 * Display an error alert
 */
export async function showError(title, text = '') {
  return themeSwal.fire({
    icon: 'error',
    iconColor: '#dc2626',
    title,
    text,
    confirmButtonText: 'Dismiss',
  })
}

/**
 * Display an info/warning alert
 */
export async function showAlert(title, text = '', icon = 'info') {
  return themeSwal.fire({
    icon,
    iconColor: icon === 'warning' ? '#d97706' : '#315d4c',
    title,
    text,
    confirmButtonText: 'OK',
  })
}

/**
 * Display a stylish confirmation modal (replaces window.confirm)
 * @returns {Promise<boolean>} true if confirmed, false if cancelled
 */
export async function showConfirm({
  title = 'Are you sure?',
  text = 'This action cannot be undone.',
  confirmButtonText = 'Yes, Proceed',
  cancelButtonText = 'Cancel',
  icon = 'warning',
  isDanger = false,
} = {}) {
  const result = await themeSwal.fire({
    icon,
    iconColor: isDanger ? '#dc2626' : (icon === 'warning' ? '#d97706' : '#315d4c'),
    title,
    text,
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText,
    reverseButtons: true,
    focusCancel: true,
  })
  return result.isConfirmed
}

/**
 * Display a transient toast notification
 */
export function showToast(title, icon = 'success') {
  const Toast = Swal.mixin({
    toast: true,
    position: 'top-end',
    showConfirmButton: false,
    timer: 3000,
    timerProgressBar: true,
    iconColor: icon === 'success' ? '#315d4c' : (icon === 'error' ? '#dc2626' : '#d97706'),
    didOpen: (toast) => {
      toast.addEventListener('mouseenter', Swal.stopTimer)
      toast.addEventListener('mouseleave', Swal.resumeTimer)
    },
  })
  return Toast.fire({
    icon,
    title,
  })
}

function escapePromptHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  })[ch])
}

/**
 * Prompt modal for Admin/Manager partial payment approval (cash at gate or external Siddhi QR UPI).
 * @returns {Promise<{ amount: number, method: string } | null>}
 */
export async function showPartialPaymentPrompt({
  id,
  name,
  service,
  totalAmount = 0,
  paidSoFar = 0,
  remainingBalance = 0,
} = {}) {
  const safeMax = Math.max(1, Math.round(Number(remainingBalance || 0)))
  const result = await themeSwal.fire({
    title: 'Record Partial Payment',
    icon: 'question',
    iconColor: '#315d4c',
    html: `
      <div style="text-align:left;font-size:13px;color:#334b40">
        <div style="background:#f3f5ef;border:1px solid #dfe7dc;border-radius:12px;padding:12px;margin-bottom:14px">
          <div style="font-weight:700;color:#173d35">${escapePromptHtml(name || 'Guest')} · ${escapePromptHtml(id || '')}</div>
          <div style="font-size:12px;color:#5b6a63;margin-top:2px">${escapePromptHtml(service || '')}</div>
          <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:8px;font-size:12px">
            <span>Total: <strong>₹${Number(totalAmount).toLocaleString('en-IN')}</strong></span>
            <span>Paid: <strong>₹${Number(paidSoFar).toLocaleString('en-IN')}</strong></span>
            <span style="color:#b45309">Remaining: <strong>₹${safeMax.toLocaleString('en-IN')}</strong></span>
          </div>
        </div>
        <label style="display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#475569;margin-bottom:4px">
          Amount Paid Now (₹)
        </label>
        <input id="swal-partial-amount" type="number" min="1" max="${safeMax}" step="1" placeholder="Enter amount (max ₹${safeMax})" style="width:100%;padding:10px 12px;border:1px solid #cbd5e1;border-radius:10px;font-size:14px;margin-bottom:12px" />
        <label style="display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#475569;margin-bottom:4px">
          Payment Mode / Source
        </label>
        <select id="swal-partial-method" style="width:100%;padding:10px 12px;border:1px solid #cbd5e1;border-radius:10px;font-size:13px;background:#fff">
          <option value="Cash at Entrance">Cash at Entrance</option>
          <option value="Other Siddhi Farms QR / UPI">Other Siddhi Farms QR / UPI</option>
          <option value="Bank Transfer / Card">Bank Transfer / Card</option>
        </select>
      </div>
    `,
    showCancelButton: true,
    confirmButtonText: 'Approve & Send Mail',
    cancelButtonText: 'Cancel',
    reverseButtons: true,
    didOpen: () => {
      const input = document.getElementById('swal-partial-amount')
      if (input) input.focus()
    },
    preConfirm: () => {
      const amountVal = Number(document.getElementById('swal-partial-amount')?.value)
      const methodVal = String(document.getElementById('swal-partial-method')?.value || 'Cash at Entrance')
      if (!Number.isFinite(amountVal) || amountVal <= 0) {
        Swal.showValidationMessage('Please enter a valid amount greater than ₹0.')
        return false
      }
      const rounded = Math.round(amountVal)
      if (rounded > safeMax) {
        Swal.showValidationMessage(`Amount cannot exceed remaining balance of ₹${safeMax.toLocaleString('en-IN')}.`)
        return false
      }
      return { amount: rounded, method: methodVal }
    },
  })

  return result.isConfirmed && result.value ? result.value : null
}

export default themeSwal
