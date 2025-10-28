#!/usr/bin/env node

/**
 * Regenerate Embeddings for Existing Documents
 *
 * This script will:
 * 1. Find all documents without embeddings
 * 2. Regenerate embeddings for them
 */

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function regenerateEmbeddings() {
  console.log('🔍 Finding documents that need embeddings...\n');

  try {
    // Get all documents
    const { data: documents, error } = await supabase
      .from('notes')
      .select('id, title, content')
      .eq('type', 'document');

    if (error) {
      console.error('❌ Error fetching documents:', error.message);
      return;
    }

    if (!documents || documents.length === 0) {
      console.log('No documents found.');
      return;
    }

    console.log(`Found ${documents.length} document(s)\n`);

    // For each document, trigger embedding generation
    for (const doc of documents) {
      console.log(`📄 Processing: ${doc.title}`);

      // Check if embeddings already exist
      const { data: existingEmbeddings } = await supabase
        .from('note_embeddings')
        .select('id')
        .eq('note_id', doc.id)
        .limit(1);

      if (existingEmbeddings && existingEmbeddings.length > 0) {
        console.log('   ℹ️  Embeddings already exist, skipping...\n');
        continue;
      }

      // Trigger embedding generation via API
      console.log('   🧠 Generating embeddings...');

      const response = await fetch('http://localhost:3000/api/embeddings/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noteId: doc.id,
          content: doc.content || '',
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log(`   ❌ Failed: ${errorData.error || 'Unknown error'}\n`);
        continue;
      }

      const result = await response.json();
      console.log(`   ✅ Created ${result.chunksCreated} embeddings\n`);
    }

    console.log('✨ Done! All documents have been processed.');
  } catch (err) {
    console.error('❌ Error:', err.message);
  }
}

regenerateEmbeddings();
