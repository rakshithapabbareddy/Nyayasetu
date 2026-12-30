import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api'

export const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('nyayasetu_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/login')) {
      localStorage.removeItem('nyayasetu_token')
      localStorage.removeItem('nyayasetu_user')
    }
    return Promise.reject(err)
  }
)

export async function downloadReport(reportType, format = 'csv', district = '') {
  const params = new URLSearchParams({ format })
  if (district && district !== 'ALL') params.set('district', district)
  const res = await api.get(`/reports/${reportType}?${params.toString()}`, {
    responseType: 'blob',
  })
  const url = window.URL.createObjectURL(new Blob([res.data]))
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', `nyayasetu_${reportType}_report.${format}`)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export function formatINR(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—'
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(val))
}
