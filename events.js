module.exports = (client) => {
  client.on('messageCreate', async (message) => {
    try {
      if (message.author?.bot) return;


      const content = String(message.content).toLowerCase().trim();

                            if (content === 'lampadaire') {
        return message.channel.send("<:lampadaire:1574446585939496991>");
      }

                                  if (content === 'gare du nord') {
        return message.channel.send("> Selon le *__clown__ DeadsLights*, Paris Gare du Nord est la meilleur gare terminus dans la zone de Paris. Tout ceux qui s'opposent à cette affirmation se retrouveront [REDACTED].");
      }
      
                            if (content === 'spotlight durex') {
        return message.channel.send("<:delta_charlie_delta:1574446325959757902>");
      }
    } catch (err) {
      console.error('Erreur messageCreate handler:', err);
    }
  });
};