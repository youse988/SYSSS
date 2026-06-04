import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://lamuwgfsqqjgdcvepgee.supabase.co'
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhbXV3Z2ZzcXFqZ2RjdmVwZ2VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2MTI3NzcsImV4cCI6MjA5NDE4ODc3N30.bn9odonfGauVasCT1uM96Wv-VITBSAfypCR4dspbi_Q'

const supabase = createClient(supabaseUrl, supabaseKey)

async function test() {
  const { data: orders, error: err1 } = await supabase.from('orders').select('*').limit(1)
  if (err1) console.error('Orders error:', err1)
  else console.log('Order row keys:', orders.length > 0 ? Object.keys(orders[0]) : 'No orders found', orders[0])

  const { data: messages, error: err2 } = await supabase.from('messages').select('*').limit(1)
  if (err2) console.error('Messages error:', err2)
  else console.log('Message row keys:', messages.length > 0 ? Object.keys(messages[0]) : 'No messages found', messages[0])
}
test()
