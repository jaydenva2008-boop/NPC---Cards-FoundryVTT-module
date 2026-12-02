
<section class="npc-card-editor">

  <header class="npc-card-editor-header">
    <h2>NPC Card Settings</h2>
    <p>Configure the information players will see when they open this NPC.</p>
  </header>

  {{#if isGM}}

    <div class="npc-card-editor-content">

      <label>
        Card description
        <textarea
          name="flags.npc-cards.card.description"
          rows="5"
          placeholder="Write a description of this NPC..."
        >{{npcCard.description}}</textarea>
      </label>

      <label>
        Additional information
        <textarea
          name="flags.npc-cards.card.additionalInfo"
          rows="5"
          placeholder="Add information for your players..."
        >{{npcCard.additionalInfo}}</textarea>
      </label>

    </div>

    <hr />

    <button type="button" data-action="openCardVisibility">
      <i class="fas fa-eye"></i>
      Player Visibility Settings
    </button>

  {{else}}

    <p>NPC Card settings are only available to the DM.</p>

  {{/if}}

</section>
