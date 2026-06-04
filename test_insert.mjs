import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://lamuwgfsqqjgdcvepgee.supabase.co'
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhbXV3Z2ZzcXFqZ2RjdmVwZ2VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2MTI3NzcsImV4cCI6MjA5NDE4ODc3N30.bn9odonfGauVasCT1uM96Wv-VITBSAfypCR4dspbi_Q'

const supabase = createClient(supabaseUrl, supabaseKey)

async function testInsert() {
  const { data, error } = await supabase.from('orders').insert([{
    client_name: 'Test Category',
    phone: '123456789',
    product: 'Test Product',
    price: 100,
    note: 'test note',
    admin_user: 'admin1',
    category: 'usma'
  }]).select()
  
  if (error) {
    console.log('Insert failed with category:', error.message)
  } else {
    console.log('Insert succeeded with category!', data)
    // Clean up
    await supabase.from('orders').delete().eq('id', data[0].id)
  }
}
testInsert()
